import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import DashboardLink from "../../components/DashboardLink";
import { LanguageSwitch } from "../../language/LanguageBar";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./feedback.css";

function Stars({ rating }) {
  return <span className="review-stars" aria-label={rating + " / 5"}>{"★".repeat(rating)}{"☆".repeat(5 - rating)}</span>;
}

function Reviewer({ row }) {
  const [failedUrl, setFailedUrl] = useState("");
  const url = row.photoUrl || "";
  const src = /^(?:\/)?uploads\//.test(url)
    ? new URL(url.replace(/^\/?/, "/"), new URL(api.defaults.baseURL, window.location.origin)).href : url;
  return <span className="review-author">
    {src && src !== failedUrl ? <img src={src} alt="" loading="lazy" onError={() => setFailedUrl(src)} /> :
      <span className="review-initial" aria-hidden="true">{Array.from(row.name || "?")[0]}</span>}
    <span><strong translate="no">{row.name}</strong><small>{row.source}</small></span>
  </span>;
}

function ReviewCard({ row, admin = false, children }) {
  const date = new Date(row.createdAt);
  return <article className={"review-story " + (admin ? "feedback-entry" : "review-tile")}>
    <header><Reviewer row={row} /></header>
    <div className="review-story-meta">
      {(!admin || row.publicReview) && <Stars rating={row.rating} />}
      <time dateTime={row.createdAt} title={date.toLocaleString("en-IN", {timeZone:"Asia/Kolkata"}) + " IST"}>
        {date.toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric", timeZone:"Asia/Kolkata"})}
      </time>
    </div>
    {admin && row.category && <small className="review-category">{row.category}</small>}
    <p translate="no">{row.message}</p>
    {children && <div className="review-story-actions">{children}</div>}
  </article>;
}

function Identity({ record }) {
  const fields = [["Full Name", record.name], ["Student ID", record.libraryId], ["Mobile Number", record.mobile],
    ["Email Address", record.email], ["Course", record.course], ["Seat Number", record.seatNumber],
    ["Daily timing", record.shift], ["Account Status", record.accountStatus]];
  return <dl className="feedback-identity">{fields.filter(([, value]) => value).map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd translate="no">{value}</dd></div>)}</dl>;
}

export default function FeedbackPage() {
  const { student, loading, session } = useAuth();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [sent, setSent] = useState(false);
  const requestId = useRef(null);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true); setError("");
    try {
      requestId.current ??= crypto.randomUUID();
      const body = Object.fromEntries(new FormData(form));
      await api.post("/feedback/reviews", { ...body, showPhoto: body.showPhoto === "on", rating: Number(body.rating), requestId: requestId.current });
      requestId.current = null; setSent(true);
    } catch (err) { setError(err.response?.data?.message || "Could not send feedback. Please retry."); }
    finally { setBusy(false); }
  }
  return <main className="feedback-page">
    <header>{student ? <DashboardLink /> : <Link to="/">Back to Home</Link>}<LanguageSwitch /></header>
    <section className="feedback-card">
      <h1>Write a review</h1>
      {loading ? <p role="status">Checking your session...</p> : session.error ? <p role="alert">{session.error} <button onClick={session.retry}>Retry</button></p> :
      sent ? <div role="status"><p>Your review is published.</p><Link to="/reviews">See all reviews</Link></div> :
      <form onSubmit={submit} onChange={() => { requestId.current = null; }}>
        <p>Your name, rating and review will appear publicly on the website.</p>
        <fieldset disabled={busy}>
          {student ? <details className="review-private"><summary>Account details for the library admin</summary><Identity record={{name:student.fullName, libraryId:student.studentId, email:student.email, mobile:student.mobile,
            course:student.course, seatNumber:student.seat?.seatNumber, shift:student.preferredShift, accountStatus:student.accountStatus}} /></details> :
            <><label>Full Name<input required maxLength={100} name="name" autoComplete="name" /></label>
            <label>Email (optional)<input type="email" maxLength={254} name="email" autoComplete="email" /></label>
            <label>Mobile (optional)<input type="tel" inputMode="tel" pattern="[0-9]{10}" maxLength={10} name="mobile" placeholder="10-digit mobile number" autoComplete="tel-national" /></label></>}
          {student && <label className="review-photo-choice"><input name="showPhoto" type="checkbox" defaultChecked /> Show my profile photo on this public review</label>}
          <fieldset className="review-rating"><legend>Your rating</legend>
            {[1,2,3,4,5].map(n => <label key={n}><input type="radio" required name="rating" value={n} /><span>{n} ★</span></label>)}
          </fieldset>
          <label>Your review<textarea name="message" rows="4" maxLength={2000} required /></label>
          {error && <p role="alert">{error}</p>}
          <button type="submit">{busy ? "Sending…" : "Publish review"}</button>
        </fieldset>
      </form>}
    </section>
  </main>;
}

export function AdminFeedback() {
  const [items, setItems] = useState([]), [cursor, setCursor] = useState(null);
  const [busy, setBusy] = useState(true), [error, setError] = useState("");
  const sequence = useRef(0);
  async function load(before) {
    const id = ++sequence.current;
    setBusy(true); setError("");
    try {
      const { data } = await adminApi.get("/feedback", { params: before ? {before} : {}, headers: { Authorization: "Bearer " + localStorage.getItem("library_admin_token") } });
      if (id !== sequence.current) return;
      setItems(previous => before ? [...previous, ...data.items] : data.items);
      setCursor(data.next);
    } catch (err) { if (id === sequence.current) setError(err.response?.data?.message || "Unable to load feedback."); }
    finally { if (id === sequence.current) setBusy(false); }
  }
  const [deleting, setDeleting] = useState("");
  async function removeReview(row) {
    if (!window.confirm("Permanently delete the review by " + row.name + "?")) return;
    setDeleting(row._id); setError("");
    try {
      await adminApi.delete("/feedback/reviews/" + row._id, { headers: { Authorization: "Bearer " + localStorage.getItem("library_admin_token") } });
      setItems(previous => previous.filter(item => item._id !== row._id));
    } catch (err) { setError(err.response?.data?.message || "Could not delete the review. Please retry."); }
    finally { setDeleting(""); }
  }
  useEffect(() => { load(); return () => { sequence.current += 1; }; }, []);
  return <section className="feedback-card"><header><h2>Feedback inbox</h2><button disabled={busy || Boolean(deleting)} onClick={() => load()}>Refresh</button></header>
    {error && <p role="alert">{error}</p>}{busy && <p role="status">Loading…</p>}
    {!busy && !error && !items.length && <p>No feedback yet.</p>}
    <div className="review-grid">{items.map(row => <ReviewCard row={row} admin key={row._id}>
      <details><summary>{row.source === "Student" ? "Student Details" : "Visitor details"}</summary><Identity record={row} /></details>
      {row.publicReview && <button type="button" className="review-delete" disabled={busy || Boolean(deleting)} onClick={() => removeReview(row)}>{deleting === row._id ? "Deleting…" : "Delete review"}</button>}
    </ReviewCard>)}</div>
    {cursor && <button disabled={busy || Boolean(deleting)} onClick={() => load(cursor)}>Load older feedback</button>}
  </section>;
}

export function Reviews({ preview = false }) {
  const [summary,setSummary] = useState(null);
  const [items, setItems] = useState([]), [next, setNext] = useState(null);
  const [busy, setBusy] = useState(true), [error, setError] = useState("");
  const controller = useRef(null);
  async function load(before, compact) {
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    setBusy(true); setError("");
    try {
      const { data } = await api.get("/feedback/reviews", {
        signal: active.signal, params: { before: before || undefined, preview: compact ? "1" : undefined },
      });
      if (active.signal.aborted) return;
      if (!before) setSummary(data.summary);
      setItems(previous => before ? [...previous, ...data.items] : data.items);
      setNext(data.next);
    } catch {
      if (!active.signal.aborted) setError("Unable to load reviews.");
    } finally { if (!active.signal.aborted) setBusy(false); }
  }
  useEffect(() => { load(null, preview); return () => controller.current?.abort(); }, [preview]);
  const Heading = preview ? "h2" : "h1";
  return <section className="library-reviews">
    {!preview && <><Link to="/">Back to Home</Link><LanguageSwitch /></>}
    <header className="reviews-heading"><Heading>Library reviews</Heading><div className="review-actions">
      <Link className="review-compose" to="/feedback">Write a review</Link>
      {preview && <Link to="/reviews">See all reviews <span aria-hidden="true">→</span></Link>}
    </div></header>
    {summary?.count > 0 && <p className="review-average"><strong>★ {summary.average.toFixed(1)} / 5</strong><span>Average rating · {summary.count} {summary.count === 1 ? "review" : "reviews"}</span></p>}
    <div className="review-grid">{items.map(row => <ReviewCard key={row._id} row={row} />)}</div>
    {busy && <p role="status">Loading…</p>}
    {error && <p role="alert">{error} <button onClick={() => load(next, preview)}>Retry</button></p>}
    {!busy && !error && !items.length && <p className="reviews-empty">No public reviews yet.</p>}
    {!preview && next && !error && <button disabled={busy} onClick={() => load(next, false)}>Load more reviews</button>}
  </section>;
}

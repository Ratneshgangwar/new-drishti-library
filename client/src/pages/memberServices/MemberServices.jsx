import {StudentUpi} from "./DirectUpi";
import AdminFees from "./AdminFees";
import {ReceiptList,ReceiptView} from "./FeeReceipts";
import { LanguageSwitch } from "../../language/LanguageBar";
import DashboardLink from "../../components/DashboardLink";
import { ExamHub } from "../exams/ExamHub";
import { AdminUpdates } from "../updates/Updates";
import FeeSummary from "./FeeSummary";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./services.css";

const tabs = ["Fees", "Waiting list", "Leave", "Seat issues"];
const path = "/member-services";
const person = (s) => (s ? s.studentId + " · " + s.fullName : "Former student");
const localDate = (stamp) =>
  new Date(new Date(stamp).getTime() + 19800000).toISOString().slice(0, 10);
function RemoveRecord({ act, busy, path, label, status }) {
  return <button type="button" disabled={busy} onClick={() => {
    if (window.confirm(label)) act("delete", "/records/" + path, { status });
  }}>Delete entry</button>;
}
function StudentQueue({ data, act, busy, preferred }) {
  const options = data.full.filter((s) => !data.shift || s === data.shift);
  if (data.waiting)
    return (
      <>
        <p>
          <strong>Position {data.waiting.position}</strong> ·{" "}
          {data.waiting.shift}
        </p>
        <button disabled={busy} onClick={() => act("delete", "/waiting")}>
          Leave waiting list
        </button>
      </>
    );
  if (data.seat) return <p>Your assigned seat is {data.seat}.</p>;
  if (!options.length)
    return (
      <p>
        Use the <Link to="/dashboard">dashboard seat map</Link> to request an
        available seat.
      </p>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        act("post", "/waiting", {
          shift: new FormData(e.currentTarget).get("shift"),
        });
      }}
    >
      <label>
        Fully booked shift
        <select name="shift" defaultValue={options.includes(preferred) ? preferred : options[0]}>
          {options.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <button disabled={busy}>Join waiting list</button>
    </form>
  );
}
function AdminQueue({ data, act, busy }) {
  return data.shifts.map((shift) => {
    const q = data.queue.filter((e) => e.shift === shift),
      seats = data.choices[shift];
    return (
      <div key={shift} className="ms-section">
        <h3>{shift}</h3>
        {!q.length ? (
          <p>Waiting list empty.</p>
        ) : (
          <>
            <ol>
              {q.map((e) => (
                <li key={e._id}>{person(e.student)} <RemoveRecord act={act} busy={busy} path={"queue/"+e._id} label={"Remove "+person(e.student)+" from the "+shift+" waiting list?"}/></li>
              ))}
            </ol>
            {seats.length ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const seatId = new FormData(e.currentTarget).get("seatId");
                  if (
                    window.confirm(
                      "Assign this seat to " + person(q[0].student) + "?",
                    )
                  )
                    act("post", "/offer", { entry: q[0]._id, shift, seatId });
                }}
              >
                <label>
                  Available seat
                  <select name="seatId">
                    {seats.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.number} · {s.type}
                      </option>
                    ))}
                  </select>
                </label>
                <button disabled={busy}>
                  Assign to {q[0].student.studentId}
                </button>
              </form>
            ) : (
              <p>Waiting for a vacancy.</p>
            )}
          </>
        )}
      </div>
    );
  });
}
function LeaveTab({ data, admin, act, busy }) {
  return (
    <>
      {!admin &&
        (data.seat ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              act("post", "/leave", Object.fromEntries(new FormData(f)), () =>
                f.reset(),
              );
            }}
          >
            <div className="ms-fields">
              <label>
                First shift date
                <input
                  type="date"
                  name="from"
                  required
                  defaultValue={data.today}
                />
              </label>
              <label>
                Last shift date
                <input
                  type="date"
                  name="through"
                  required
                  defaultValue={data.today}
                />
              </label>
            </div>
            <label>
              Reason
              <textarea name="reason" required maxLength={300} />
            </label>
            <small>For night shifts, choose the date the shift starts.</small>
            <button disabled={busy}>Request leave</button>
          </form>
        ) : (
          <p>Leave requests open after seat allocation.</p>
        ))}
      <h3>{admin ? "Leave requests" : "My requests"}</h3>
      {!data.leaves.length && <p>No leave requests.</p>}
      <ul>
        {data.leaves.map((l) => (
          <li key={l._id}>
            <div>
              <strong>
                {l.day} · {l.shift}
              </strong>
              <small>
                {admin && person(l.student) + " · "}
                {l.status}
              </small>
              <p>{l.reason}</p>
            </div>
            {admin && <RemoveRecord act={act} busy={busy} status={l.status} path={"leave/"+l._id} label={"Delete "+person(l.student)+"’s leave for "+l.day+"? Approved leave will also be removed from attendance reports."}/>}
            {admin && l.status === "Pending" && (
              <div className="ms-actions">
                {["Approved", "Rejected"].map((status, i) => (
                  <button
                    disabled={busy}
                    key={status}
                    onClick={() => act("patch", "/leave/" + l._id, { status })}
                  >
                    {i ? "Reject" : "Approve"}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
function IssuesTab({ data, admin, act, busy }) {
  return (
    <>
      {!admin &&
        (data.seat ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              act("post", "/issues", Object.fromEntries(new FormData(f)), () =>
                f.reset(),
              );
            }}
          >
            <label>
              Report a problem at seat {data.seat}
              <textarea
                required
                name="description"
                maxLength={500}
                placeholder="Describe the problem"
              />
            </label>
            <button disabled={busy}>Send report</button>
          </form>
        ) : (
          <p>An assigned seat is required to report a seat issue.</p>
        ))}
      <h3>{admin ? "Reported issues" : "My reports"}</h3>
      {!data.issues.length && <p>No issues reported.</p>}
      <ul>
        {data.issues.map((i) => (
          <li key={i._id}>
            <div>
              <strong>
                {i.seatNumber} · {i.status}
              </strong>
              <small>
                {admin && person(i.student) + " · "}
                {localDate(i.createdAt)}
              </small>
              <p>{i.description}</p>
            </div>
            {admin && <RemoveRecord act={act} busy={busy} status={i.status} path={"issues/"+i._id} label={"Delete the seat issue for "+person(i.student)+" at seat "+i.seatNumber+"?"}/>}
            {admin && i.status !== "Resolved" && (
              <button
                disabled={busy}
                onClick={() =>
                  act("patch", "/issues/" + i._id, {
                    status: i.status === "Open" ? "In progress" : "Resolved",
                  })
                }
              >
                {i.status === "Open" ? "Start work" : "Mark resolved"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
export default function MemberServices({ admin = false, onViewStudent, section }) {
  const adminFees = admin && section === "Fees";
  const profileFees = !admin && section === "Fees";
  const [params] = useSearchParams();
  const [tab, setTab] = useState(section || (!admin && ({waiting:"Waiting list",leave:"Leave",issues:"Seat issues"})[params.get("tab")]) || (admin ? tabs[0] : "Waiting list")),
    [data, setData] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [receipt, setReceipt] = useState(null);
  const request = useCallback(
    (method, url, body) =>
      (admin ? adminApi : api).request({
        method,
        url: path + url,
        data: body,
        ...(admin
          ? {
              headers: {
                Authorization:
                  "Bearer " + localStorage.getItem("library_admin_token"),
              },
            }
          : {}),
      }),
    [admin],
  );
  const sequence = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const message = (e) => e.response?.data?.message || "Unable to load services. Please retry.";
  const load = useCallback(async () => {
    const id = ++sequence.current;
    setRefreshing(true);
    try {
      const resource = admin ? "/admin" : "/mine";
      const response = await request("get", (adminFees || profileFees) ? resource+"?section=fees" : resource);
      if (id === sequence.current) { setData(response.data); setError(""); }
    } catch (e) {
      if (id === sequence.current) setError(message(e));
    } finally {
      if (id === sequence.current) setRefreshing(false);
    }
  }, [request, admin, adminFees, profileFees]);
  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => { if (mounted) load(); });
    return () => { mounted = false; sequence.current += 1; };
  }, [load]);
  useEffect(() => {
    if (!admin || tab !== "Waiting list" || busy) return;
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => window.clearInterval(timer);
  }, [admin, tab, busy, load]);
  useEffect(()=>{
    if (tab!=="Fees") return;
    const incoming = e => { if (e.data?.type === "library-fees-changed") load(); };
    navigator.serviceWorker?.addEventListener("message",incoming);
    window.addEventListener("focus",load);
    window.addEventListener("library-fees-changed",load);
    return ()=>{
      navigator.serviceWorker?.removeEventListener("message",incoming);
      window.removeEventListener("focus",load);
      window.removeEventListener("library-fees-changed",load);
    };
  },[load,tab]);
  const [refreshCount, setRefreshCount] = useState(0);
  async function act(method, url, body, after) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await request(method, url, body);
      after?.(r.data);
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ms" id={profileFees ? "my-fees" : undefined} aria-label={profileFees ? "My fees" : undefined}>
      {!admin && !profileFees && <DashboardLink />}
      {!(admin && tab === "Exam travel help") && <header>
        <h2>{profileFees ? "My fees" : adminFees ? "Fees & renewals" : section || (admin ? "Fees & student services" : "Student services")}</h2>
        <button
          disabled={busy || refreshing}
          onClick={() => {
            setError("");
            setRefreshCount(v => v + 1);
            load();
          }}
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </header>}
      {!admin && !profileFees && <LanguageSwitch />}
      {!section && <nav aria-label="Student services">
        {(admin ? [...tabs,"Notices & shift changes","Exam travel help"] : tabs.filter(t => t !== "Fees")).map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() => {
              setTab(t);
              setReceipt(null);
              setError("");
            }}
          >
            {t}
          </button>
        ))}
      </nav>}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading…</p>}
      {admin && tab === "Notices & shift changes" && <AdminUpdates revision={refreshCount} />}
      {admin && tab === "Exam travel help" && <ExamHub admin parentRefresh={refreshCount} onViewStudent={onViewStudent} />}
      {data &&
        (receipt ? (
          <ReceiptView r={receipt} close={() => setReceipt(null)} />
        ) : (
          <>
            {tab === "Fees" &&
              (admin ? (
                <AdminFees data={data} {...{act,busy,request,onViewStudent}} reload={load}/>
              ) : (
                <>
                  <FeeSummary cycle={data.feeCycle} periods={data.periods} monthlyFeePaise={data.monthlyFeePaise}/>
                  <StudentUpi data={data.upi} cycle={data.feeCycle} {...{act,busy}}/>
                  {data.upi?.enabled === false && !data.upi.active && <aside className="fee-payment-note"><strong>Pay at reception</strong><p>The library has not set up its payment QR yet. Reception accepts cash or UPI.</p></aside>}
                  <h3>My receipts</h3>
                  <ReceiptList rows={data.receipts} onOpen={setReceipt} />
                </>
              ))}
            {tab === "Waiting list" &&
              (admin ? (
                <AdminQueue data={data} act={act} busy={busy} />
              ) : (
                <StudentQueue data={data} act={act} busy={busy} preferred={params.get("shift")} />
              ))}
            {tab === "Leave" && <LeaveTab {...{ data, admin, act, busy }} />}
            {tab === "Seat issues" && (
              <IssuesTab {...{ data, admin, act, busy }} />
            )}
          </>
        ))}
    </section>
  );
}

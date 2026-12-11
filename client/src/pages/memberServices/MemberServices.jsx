import MonthlyFeesExport from "./MonthlyFeesExport";
import { LanguageSwitch } from "../../language/LanguageBar";
import DashboardLink from "../../components/DashboardLink";
import { ExamHub } from "../exams/ExamHub";
import { AdminUpdates } from "../updates/Updates";
import { membership } from "./membership";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./services.css";

const tabs = ["Fees", "Waiting list", "Leave", "Seat issues"];
const path = "/member-services";
const money = (paise) =>
  (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const person = (s) => (s ? s.studentId + " · " + s.fullName : "Former student");
const localDate = (stamp) =>
  new Date(new Date(stamp).getTime() + 19800000).toISOString().slice(0, 10);
function receiptsFor(data, id) {
  return data.receipts.filter((r) => String(r.student) === id);
}
function RemoveRecord({ act, busy, path, label, status }) {
  return <button type="button" disabled={busy} onClick={() => {
    if (window.confirm(label)) act("delete", "/records/" + path, { status });
  }}>Delete entry</button>;
}
function ReceiptList({ rows, onOpen, act, busy }) {
  return rows.length ? (
    <ul>
      {rows.map((r) => (
        <li key={r._id}>
          <div>
            <strong>
              {money(r.amountPaise)} · {r.mode}
            </strong>
            <small>
              {r.name} · {r.from} to {r.through}
            </small>
          </div>
          <button type="button" onClick={() => onOpen(r)}>
            View receipt
          </button>
          {act && <button type="button" disabled={busy} onClick={() => {
            const reason = window.prompt("Cancel " + r.name + "’s receipt for " + money(r.amountPaise) + " (" + r.from + " to " + r.through + ")? This removes paid coverage for this receipt. Enter a reason.");
            if (reason?.trim()) act("delete", "/records/fees/" + r._id, { reason: reason.trim() });
          }}>Cancel receipt</button>}
        </li>
      ))}
    </ul>
  ) : (
    <p>No receipts recorded.</p>
  );
}
function ReceiptView({ r, close }) {
  return (
    <article className="ms-receipt">
      <h2>New Drishti Library</h2>
      <h3>Fees receipt</h3>
      <dl>
        {Object.entries({
          "Receipt number": "NDL-" + r._id.toUpperCase(),
          Student: r.name,
          "Student ID": r.libraryId,
          "Received on": localDate(r.createdAt),
          "Payment mode": r.mode,
          "Paid period": r.from + " to " + r.through,
          "Amount received": money(r.amountPaise),
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="ms-actions">
        <button onClick={() => window.print()}>Print / Save PDF</button>
        <button onClick={close}>Close receipt</button>
      </div>
    </article>
  );
}
function PaymentForm({ data, act, onOpen, busy }) {
  const [id, setId] = useState(""),
    [filter, setFilter] = useState("All"),
    [search, setSearch] = useState("");
  const [requestId, newKey] = useState(() => crypto.randomUUID());
  const paid = data.students.map((s) => ({
    s,
    ...membership(receiptsFor(data, s._id), data.today),
  }));
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget,
      fields = Object.fromEntries(new FormData(form));
    if (
      !window.confirm(
        "Confirm " +
          fields.mode +
          " payment of ₹" +
          fields.amount +
          " received for " +
          person(data.students.find((s) => s._id === id)) +
          "?",
      )
    )
      return;
    await act("post", "/fees", { ...fields, student: id, requestId }, (r) => {
      newKey(crypto.randomUUID());
      onOpen(r);
    });
  }
  return (
    <>
      <MonthlyFeesExport today={data.today} />
      <h3>Membership renewals</h3>
      <div className="ms-fields">
        <label>
          Search students
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or student ID"
          />
        </label>
        <label>
          Renewal status
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {["All", "Due", "Renewing soon", "Paid"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <ul className="ms-scroll">
        {paid
          .filter(
            ({ s, group }) =>
              (filter === "All" || filter === group) &&
              person(s).toLowerCase().includes(search.toLowerCase()),
          )
          .map(({ s, label }) => (
            <li key={s._id}>
              <div>
                <strong>{person(s)}</strong>
                <small>{label}</small>
              </div>
              <button
                onClick={() => {
                  setId(s._id);
                  newKey(crypto.randomUUID());
                }}
              >
                Select
              </button>
            </li>
          ))}
      </ul>
      {id && (
        <>
          <h3>
            Record payment · {person(data.students.find((s) => s._id === id))}
          </h3>
          <form
            key={id}
            onSubmit={save}
            onChange={() => newKey(crypto.randomUUID())}
          >
            <div className="ms-fields">
              <label>
                Amount (₹)
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="9999999.99"
                  required
                />
              </label>
              <label>
                Payment received by
                <select name="mode">
                  <option>Cash</option>
                  <option>UPI</option>
                </select>
              </label>
              <label>
                Fees from
                <input
                  name="from"
                  type="date"
                  required
                  defaultValue={data.today}
                />
              </label>
              <label>
                Paid through (inclusive)
                <input name="through" type="date" required />
              </label>
            </div>
            <button disabled={busy}>Confirm received payment</button>
          </form>
          <h3>Receipts</h3>
          <ReceiptList rows={receiptsFor(data, id)} onOpen={onOpen} act={act} busy={busy} />
        </>
      )}
    </>
  );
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
  const [params] = useSearchParams();
  const [tab, setTab] = useState(section || (!admin && ({waiting:"Waiting list",leave:"Leave",issues:"Seat issues"})[params.get("tab")]) || tabs[0]),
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
      const response = await request("get", admin ? "/admin" : "/mine");
      if (id === sequence.current) { setData(response.data); setError(""); }
    } catch (e) {
      if (id === sequence.current) setError(message(e));
    } finally {
      if (id === sequence.current) setRefreshing(false);
    }
  }, [request, admin]);
  useEffect(() => {
    load();
    return () => { sequence.current++; };
  }, [load]);
  useEffect(() => {
    if (!admin || tab !== "Waiting list" || busy) return;
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => window.clearInterval(timer);
  }, [admin, tab, busy, load]);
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
    <section className="ms">
      {!admin && <DashboardLink />}
      <header>
        <h2>{section || "Fees & student services"}</h2>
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
      </header>
      {!admin && <LanguageSwitch />}
      {!section && <nav aria-label="Student services">
        {(admin ? [...tabs,"Notices & shift changes","Exam travel help"] : tabs).map((t) => (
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
                <PaymentForm
                  data={data}
                  act={act}
                  busy={busy}
                  onOpen={setReceipt}
                />
              ) : (
                <>
                  <h3>{membership(data.receipts, data.today).label}</h3>
                  <p>
                    Pay at the counter by cash or UPI. Your receipt appears
                    after staff confirm the payment.
                  </p>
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

import { LanguageSwitch } from "../../language/LanguageBar";
import DashboardLink from "../../components/DashboardLink";
import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { TravelGroup, CentreReview, useTravelGroup } from "./TravelGroup";
import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./exam.css";

const ExamRoster=lazy(()=>import("./ExamRoster"));

function countdown(date, today) {
  if (!date) return "Awaiting exam date";
  const days = (Date.parse(date) - Date.parse(today)) / 86400000;
  if (days === 0) return "Exam is today";
  if (days < 0) return "Exam date has passed";
  return days + " days left";
}
function examDate(day) {
  return day
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(day))
    : "";
}
function ExamForm({ exam, save, busy }) {
  return (
    <details className="eh-formbox">
      <summary>{exam ? "Edit details" : "Add an exam"}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (
            await save(
              exam ? "patch" : "post",
              exam ? "/" + exam._id : "",
              Object.fromEntries(new FormData(form)),
            )
          ) {
            if (!exam) form.reset();
            form.closest("details").open = false;
          }
        }}
      >
        <label>
          Exam name
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={exam?.name}
            placeholder="SSC CGL 2027 · Tier 1"
          />
        </label>
        <label>
          Form status
          <select
            name="registration"
            defaultValue={exam?.registration || "Preparing"}
          >
            <option value="Preparing">Preparing</option>
            <option value="Registered">Registered</option>
          </select>
        </label>
        <label>
          Exam date (optional)
          <input type="date" name="date" defaultValue={exam?.date} />
        </label>
        <button disabled={busy}>{exam ? "Save changes" : "Add exam"}</button>
      </form>
    </details>
  );
}
const newQuestionId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
function TravelForm({ exam, save, busy }) {
  const key = useRef(null);
  return (
    <details className="eh-formbox">
      <summary>Ask about buses or routes</summary>
      <form
        onChange={() => {
          key.current = null;
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          key.current ??= newQuestionId();
          if (
            await save("post", "/" + exam._id + "/questions", {
              ...Object.fromEntries(new FormData(f)),
              requestId: key.current,
            })
          ) {
            f.reset();
            key.current = null;
            f.closest("details").open = false;
          }
        }}
      >
        <label>
          Where will you start from?
          <input
            name="origin"
            required
            maxLength={120}
            placeholder="Town or bus stand"
          />
        </label>
        <label>
          Exam centre or city
          <input name="destination" required maxLength={180} />
        </label>
        <label>
          Question
          <textarea
            name="text"
            required
            maxLength={600}
            placeholder="My reporting time is 9 AM. Which bus stop should I use?"
          />
        </label>
        <button disabled={busy}>Send question to admin</button>
      </form>
    </details>
  );
}
function ExamDetail({ exam, today, save, busy, revision }) {
  const [tab, setTab] = useState("Exam details");
  const group = useTravelGroup(exam._id, revision);
  const pending =
    group.data?.peers.filter((p) => p.status === "Pending" && p.incoming)
      .length || 0;
  return (
    <article>
      <h3>{exam.name}</h3>
      <p className="eh-count">
        {countdown(exam.date, today)} {exam.date && " · " + examDate(exam.date)}
      </p>
      <nav aria-label="Exam sections">
        {["Exam details", "Travel group", "Ask the admin"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
            {t === "Travel group" && pending > 0 ? " (" + pending + ")" : ""}
          </button>
        ))}
      </nav>
      {tab === "Exam details" && (
        <>
          <p>
            {exam.registration === "Registered"
              ? "Registered"
              : "Preparing"}
          </p>
          <ExamForm {...{ exam, save, busy }} />
        </>
      )}
      {tab === "Travel group" && <TravelGroup exam={exam} state={group} />}
      {tab === "Ask the admin" && (
        <>
          <TravelForm {...{ exam, save, busy }} />
          {[...exam.questions].reverse().map((q) => (
            <div className="eh-thread" key={q._id}>
              <b>
                {q.origin} → {q.destination}
              </b>
              <p>{q.text}</p>
              <p>{q.answer || "Awaiting an admin reply"}</p>
            </div>
          ))}
        </>
      )}
    </article>
  );
}
function AdminPanel({ data, save, busy, onViewStudent, revision }) {
  return (
    <>
      <div className="exam-admin-sections">
      <section className="exam-admin-group"><CentreReview revision={revision} /></section>
      <Suspense fallback={<p>Loading exam roster…</p>}><ExamRoster students={data.students||[]} onViewStudent={onViewStudent} save={save} busy={busy}/></Suspense>
      <section className="exam-admin-group"><h3>Bus and route questions ({data.questions.length})</h3>
      {!data.questions.length && <p>No questions yet.</p>}
      {data.questions.map((q) => (
        <article key={q.id}>
          <h4>
            {q.name} {q.date && "· " + examDate(q.date)}
          </h4>
          <p>
            {q.student} · {q.libraryId}
          </p>
          <p>
            <b>
              {q.origin} → {q.destination}
            </b>
          </p>
          <p>{q.text}</p>
          <button
            disabled={busy}
            onClick={() =>
              window.confirm(
                "Permanently delete this travel question and its reply?",
              ) && save("delete", "/" + q.examId + "/questions/" + q.id)
            }
          >
            Delete question
          </button>
          {q.answer ? (
            <p className="eh-answer">Admin reply · {q.answer}</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save(
                  "patch",
                  "/" + q.examId + "/questions/" + q.id + "/answer",
                  { answer: new FormData(e.currentTarget).get("answer") },
                );
              }}
            >
              <label>
                Reply to the student
                <textarea name="answer" required maxLength={1000} />
              </label>
              <button disabled={busy}>Send reply</button>
            </form>
          )}
        </article>
      ))}
      </section>
      </div>
    </>
  );
}
export function ExamHub({ admin = false, compact = false, parentRefresh = 0, onViewStudent }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const revision = parentRefresh + ":" + refreshCount;
  const [selected, setSelected] = useState("");
  const version = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const request = useCallback(
    (method, path, body) =>
      (admin ? adminApi : api).request({
        method,
        url: "/exams" + path,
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
  const load = useCallback(async () => {
    const id = ++version.current;
    setRefreshing(true);
    try {
      const r = await request(
        "get",
        admin ? "/admin" : compact ? "/summary" : "/mine",
      );
      if (version.current === id) { setData(r.data); setError(""); }
    } catch (e) {
      if (version.current === id)
        setError(
          e.response?.data?.message ||
            "Exam details could not be loaded. Tap Refresh.",
        );
    } finally { if (id === version.current) setRefreshing(false); }
  }, [admin, compact, request]);
  useEffect(() => {
    load();
    const refresh = () => {
      if (!document.hidden) load();
    };
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      version.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, revision]);
  async function save(method, path, body) {
    setBusy(true);
    setError("");
    try {
      await request(method, path, body);
      setRefreshCount(v => v + 1);
      return true;
    } catch (e) {
      setError(e.response?.data?.message || "Save failed. Please retry.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (compact)
    return (
      <section className="eh eh-compact">
        <div>
          <h2>Next exam</h2>
          <p>
            {data?.next
              ? data.next.name + " · " + countdown(data.next.date, data.today)
              : error ||
                (data ? "Add an exam or update its date." : "Loading…")}
          </p>
        </div>
        <Link to="/my-exams">My exams →</Link>
      </section>
    );
  const sorted = [...(data?.exams || [])].sort((a, b) =>
    (a.date && a.date >= data.today ? a.date : "9999").localeCompare(
      b.date && b.date >= data.today ? b.date : "9999",
    ),
  );
  const current = sorted.find((e) => e._id === selected) || sorted[0];
  return (
    <section className="eh">
      {!admin && <DashboardLink />}
      <header>
        <h2>{admin ? "Exam travel help" : "My exams"}</h2>
        <button
          type="button"
          disabled={busy || refreshing}
          onClick={() => {
            setError("");
            setRefreshCount(v => v + 1);
          }}
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </header>
      {!admin && <LanguageSwitch />}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading exams…</p>}
      {data &&
        (admin ? (
          <AdminPanel {...{ data, save, busy, onViewStudent, revision }} />
        ) : (
          <>
            <ExamForm {...{ save, busy }} />
            {!data.exams.length && (
              <p>
                Add an exam to see your countdown and plan your trip to the centre.
              </p>
            )}
            {current && (
              <>
                <label>
                  Choose exam
                  <select
                    value={current._id}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    {sorted.map((e) => (
                      <option key={e._id} value={e._id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>
                <ExamDetail
                  key={current._id}
                  revision={revision}
                  exam={current}
                  today={data.today}
                  save={save}
                  busy={busy}
                />
              </>
            )}
          </>
        ))}
    </section>
  );
}

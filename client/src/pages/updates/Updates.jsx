import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./updates.css";

function useUpdates(path, admin = false, poll = false) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const request = useCallback(
    (method, url, body, signal) =>
      (admin ? adminApi : api).request({
        method,
        url: "/updates" + url,
        data: body,
        signal,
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
  const load = useCallback(
    async (signal) => {
      const r = await request("get", path, undefined, signal);
      if (!signal?.aborted) {
        setData(r.data);
        setError("");
      }
    },
    [request, path],
  );
  useEffect(() => {
    const ctrl = new AbortController();
    const refresh = () =>
      load(ctrl.signal).catch(() => {
        if (!ctrl.signal.aborted)
          setError("Updates unavailable. Please retry.");
      });
    refresh();
    const tick = poll
      ? setInterval(() => {
          if (!document.hidden) refresh();
        }, 60000)
      : null;
    return () => {
      ctrl.abort();
      clearInterval(tick);
    };
  }, [load, poll]);
  async function act(method, url, body) {
    setBusy(true);
    setError("");
    try {
      await request(method, url, body);
      await load();
      return true;
    } catch (e) {
      setError(e.response?.data?.message || "Unable to save. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    data,
    error,
    act,
    busy,
    retry: () => load().catch(() => setError("Unable to refresh.")),
  };
}
function Notices({ rows }) {
  return rows.map((notice) => (
    <article className="du-notice" key={notice._id}>
      <small>
        {notice.kind} · Until {notice.through}
      </small>

      <h3>{notice.title}</h3>

      {notice.message.length > 300 ? (
        <details className="du-guide">
          <summary>Poora notice padhein</summary>

          <div
            className="du-guide-body"
            role="region"
            aria-label={notice.title}
            tabIndex={0}
          >
            {notice.message.split(/\r?\n\s*\r?\n/).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </details>
      ) : (
        <p>{notice.message}</p>
      )}
    </article>
  ));
}
export function PublicBoard() {
  const { data } = useUpdates("/public", false, true);
  return data?.length ? (
    <section className="du du-public" aria-label="Public notices and offers">
      <h2>Notices &amp; offers</h2>
      <Notices rows={data} />
    </section>
  ) : null;
}
function PushControl() {
  const supported =
    typeof Notification !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    window.isSecureContext;
  const [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (supported)
      navigator.serviceWorker
        .getRegistration("/")
        .then((r) => r?.pushManager.getSubscription())
        .then((s) =>
          setEnabled(
            Boolean(
              s &&
              localStorage.getItem("drishtiPushOwner") ===
                JSON.parse(localStorage.getItem("library_student") || "null")
                  ?.studentId,
            ),
          ),
        )
        .catch(() => {});
  }, [supported]);
  async function toggle() {
    setBusy(true);
    setMessage("");
    try {
      if (!enabled && (await Notification.requestPermission()) !== "granted")
        throw Error(
          "Enable notifications in your browser settings to receive reminders.",
        );
      const reg = await navigator.serviceWorker.register("/reminder-sw.js");
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (enabled && sub) {
        await api.delete("/updates/push", { data: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
        localStorage.removeItem("drishtiPushOwner");
        setEnabled(false);
      } else {
        if (!sub) {
          const { data } = await api.get("/updates/push/key");
          const s = data.publicKey.replace(/-/g, "+").replace(/_/g, "/");
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: Uint8Array.from(atob(s), (c) =>
              c.charCodeAt(0),
            ),
          });
        }
        await api.post("/updates/push", sub.toJSON());
        localStorage.setItem(
          "drishtiPushOwner",
          JSON.parse(localStorage.getItem("library_student") || "{}").studentId,
        );
        setEnabled(true);
      }
    } catch (e) {
      setMessage(e.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button disabled={!supported || busy} onClick={toggle}>
        {enabled ? "Turn off phone reminders" : "Enable phone reminders"}
      </button>
      {!supported && (
        <p>
          Phone reminders need a supported browser. On iPhone, open the site
          from the Home Screen.
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
export function StudentUpdates() {
  const { data, error, busy, act, retry } = useUpdates("/mine", false, true);
  if (!data)
    return error ? (
      <div className="du">
        <p>{error}</p>
        <button onClick={retry}>Retry updates</button>
      </div>
    ) : null;
  return (
    <section className="du">
      <h2 id="request-updates">My requests &amp; updates</h2>
      {error && <p role="alert">{error}</p>}
      {data.renewal && (
        <p className="du-reminder">
          Membership{" "}
          {data.renewal.days === 0
            ? "ends today"
            : "ends in " + data.renewal.days + " day(s)"}{" "}
          · {data.renewal.end} · <Link to="/member-services">View fees</Link>
        </p>
      )}
      {data.waiting && (
        <p>
          <Link to="/member-services?tab=waiting">
            Waiting list · {data.waiting.shift} · Position{" "}
            {data.waiting.position}
          </Link>
        </p>
      )}
      {data.updates.length ? (
        <ul>
          {data.updates.map((u) => (
            <li key={u.id}>
              {u.link.includes("#") ? (
                <a
                  href={
                    data.allocated || !u.link.endsWith("#shift-change")
                      ? u.link.slice(u.link.indexOf("#"))
                      : "#request-updates"
                  }
                  onClick={() => {
                    const panel = document.getElementById("shift-change");
                    if (u.link.endsWith("#shift-change") && panel)
                      panel.open = true;
                  }}
                >
                  {u.text}
                </a>
              ) : (
                <Link to={u.link}>{u.text}</Link>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>No recent requests.</p>
      )}
      <PushControl />
      <Notices rows={data.notices} />
      {data.allocated && (
        <details id="shift-change">
          <summary>Request a shift change</summary>
          <p>
            Your current seat and timing stay confirmed while the admin reviews
            your request.
          </p>
          {data.changes.some((c) => c.status === "Pending") ? (
            <p>Shift change awaiting approval.</p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await act("post", "/changes", {
                  shift: new FormData(e.currentTarget).get("shift"),
                });
              }}
            >
              <label>
                New timing
                <select name="shift" required defaultValue="">
                  <option value="" disabled>
                    Choose a timing
                  </option>
                  {data.shifts
                    .filter((s) => s !== data.shift)
                    .map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
              </label>
              <button disabled={busy}>Request change</button>
            </form>
          )}
        </details>
      )}
    </section>
  );
}
export function AdminUpdates() {
  const { data, error, busy, act, retry } = useUpdates("/admin", true);
  if (!data)
    return (
      <section className="du">
        {error || "Loading…"} {error && <button onClick={retry}>Retry</button>}
      </section>
    );
  return (
    <section className="du">
      <h2>Notices &amp; shift changes</h2>
      {error && <p role="alert">{error}</p>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (
            await act(
              "post",
              "/notices",
              Object.fromEntries(new FormData(form)),
            )
          )
            form.reset();
        }}
      >
        <label>
          Type
          <select name="kind">
            <option>Notice</option>
            <option>Offer</option>
          </select>
        </label>
        <label>
          Who can see it?
          <select name="audience">
            {["Public", "Students", ...data.shifts].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Title
          <input name="title" maxLength="100" required />
        </label>
        <label>
          Message
          <textarea name="message" maxLength="600" required />
        </label>
        <label>
          From (IST)
          <input name="from" type="date" required />
        </label>
        <label>
          Through (IST)
          <input name="through" type="date" required />
        </label>
        <button disabled={busy}>Publish</button>
      </form>
      <h3>Published and scheduled</h3>
      {data.notices
        .filter((n) => !n.archived)
        .map((n) => (
          <article key={n._id}>
            <b>{n.title}</b>
            <p>
              {n.audience} · {n.from} – {n.through}
            </p>
            <button
              disabled={busy}
              onClick={() => act("patch", "/notices/" + n._id + "/archive")}
            >
              Remove from board
            </button>
          </article>
        ))}
      <details>
        <summary>Manage notices and dashboard updates</summary>
        <h3>Delete notices or offers</h3>
        {data.notices.map((n) => (
          <article key={n._id}>
            <b>{n.title}</b>
            <p>
              {n.kind} · {n.through}
              {n.archived && " · Archived"}
            </p>
            <button
              disabled={busy}
              onClick={() =>
                window.confirm('Permanently delete "' + n.title + '"?') &&
                act("delete", "/notices/" + n._id)
              }
            >
              Delete permanently
            </button>
          </article>
        ))}
        <h3>Student feed updates</h3>
        <p>
          Removing an update clears the dashboard entry. The original request
          stays in its own section.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const before = new FormData(e.currentTarget).get("before");
            if (
              window.confirm(
                "Clear all student feed updates before " +
                  before +
                  " (India time)?",
              )
            )
              act("post", "/feed/clear", { before });
          }}
        >
          <label>
            Clear entries dated before
            <input type="date" name="before" required />
          </label>
          <button disabled={busy}>Clear older updates</button>
        </form>
        {(data.feed || []).map((u) => (
          <article key={u.type + u.id}>
            <b>
              {u.name} · {u.libraryId}
            </b>
            <p>
              {u.type} · {u.detail} · {u.status} ·{" "}
              {new Date(u.at).toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}
            </p>
            <button
              disabled={busy}
              onClick={() =>
                window.confirm(
                  "Remove this entry from the student dashboard?",
                ) &&
                act("delete", "/feed/" + u.type + "/" + u.id, {
                  status: u.status,
                })
              }
            >
              Remove update
            </button>
          </article>
        ))}
      </details>
      <h3>Pending shift changes</h3>
      {!data.changes.length && <p>No pending shift changes.</p>}
      {data.changes.map((c) => (
        <article key={c._id}>
          <strong>
            {c.student?.fullName} · {c.student?.studentId} · {c.seatNumber}
          </strong>
          <p>
            {c.previous} → {c.requested}
          </p>
          <button
            disabled={busy}
            onClick={() =>
              window.confirm(
                "Delete this pending shift request for " +
                  c.student?.studentId +
                  "?",
              ) && act("delete", "/changes/" + c._id)
            }
          >
            Delete request
          </button>
          {["Approved", "Rejected"].map((status, i) => (
            <button
              key={status}
              disabled={busy}
              onClick={() => act("patch", "/changes/" + c._id, { status })}
            >
              {i ? "Reject" : "Approve"}
            </button>
          ))}
        </article>
      ))}
    </section>
  );
}

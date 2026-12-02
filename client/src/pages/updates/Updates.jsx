import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./updates.css";

function useUpdates(path, admin = false, poll = false, revision = 0) {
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
  const sequence = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(
    async (signal) => {
      const id = ++sequence.current;
      setRefreshing(true);
      try {
        const r = await request("get", path, undefined, signal);
        if (id === sequence.current && !signal?.aborted) {
          setData(r.data);
          setError("");
        }
      } catch (e) {
        if (id === sequence.current && !signal?.aborted)
          setError(e.response?.data?.message || "Unable to refresh.");
      } finally {
        if (id === sequence.current && !signal?.aborted) setRefreshing(false);
      }
    },
    [request, path],
  );
  useEffect(() => {
    const ctrl = new AbortController();
    const refresh = () => load(ctrl.signal);
    refresh();
    const tick = poll
      ? setInterval(() => {
          if (!document.hidden) refresh();
        }, 60000)
      : null;
    return () => {
      sequence.current++;
      ctrl.abort();
      clearInterval(tick);
    };
  }, [load, poll, revision]);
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
    refreshing,
    retry: () => load(),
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
          <summary>Read full notice</summary>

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
function SeatChangeForm({ shift, busy, act }) {
  const [choices, setChoices] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/seats/available", { params: { shift }, signal: controller.signal })
      .then(({ data }) => {
        if (!Array.isArray(data.seats)) throw new Error();
        if (!controller.signal.aborted) setChoices(data.seats);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Unable to load seats.");
      });
    return () => controller.abort();
  }, [shift, attempt]);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        act("post", "/changes", {
          seatId: new FormData(event.currentTarget).get("seatId"),
        });
      }}
    >
      <p>
        Your current seat stays assigned until the admin approves your request.
      </p>
      <label>
        Available seat · {shift}
        <select
          name="seatId"
          required
          defaultValue=""
          disabled={busy || !choices?.length}
        >
          <option value="">
            {choices === null && !error ? "Loading seats…" : "Choose a seat"}
          </option>
          {choices?.map((seat) => (
            <option key={seat._id} value={seat._id}>
              {seat.seatNumber} · {seat.seatType}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {choices?.length === 0 && <p>No seats available for this timing.</p>}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setError("");
          setChoices(null);
          setAttempt((n) => n + 1);
        }}
      >
        Refresh seats
      </button>
      <button disabled={busy || !choices?.length}>
        Submit seat change request
      </button>
    </form>
  );
}

const updateDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

function RequestActivity({ updates }) {
  // The API returns the most recent changes first.
  const [now] = useState(() => Date.now());
  const first = updates[0];
  const timestamp = Date.parse(first?.at);
  const recent =
    now !== null &&
    Number.isFinite(timestamp) &&
    timestamp >= now - 7 * 86400000;
  const history = recent ? updates.slice(1) : updates;

  function row(update) {
    const time = Date.parse(update.at);
    return (
      <li key={update.id}>
        <Link to={update.link}>{update.text}</Link>
        {Number.isFinite(time) && (
          <time dateTime={update.at}>{updateDate.format(time)}</time>
        )}
      </li>
    );
  }

  return (
    <section className="du-activity">
      <h3>Latest update</h3>
      {recent ? (
        <ul>{row(first)}</ul>
      ) : (
        <p>No new requests or status changes in the last 7 days.</p>
      )}
      {history.length > 0 && (
        <details>
          <summary>
            Earlier updates <small>({history.length})</small>
          </summary>
          <ul>{history.map(row)}</ul>
        </details>
      )}
    </section>
  );
}

export function StudentUpdates() {
  const { data, error, busy, act, retry, refreshing } = useUpdates(
    "/mine",
    false,
    true,
  );
  const { hash } = useLocation();
  const loaded = Boolean(data);
  useEffect(() => {
    if (!loaded) return;
    const target = document.getElementById(hash.slice(1));
    if (target?.tagName === "DETAILS") target.open = true;
    if (
      target &&
      ["shift-change", "seat-change", "request-updates"].includes(target.id)
    )
      target.scrollIntoView({ block: "start" });
  }, [hash, loaded]);
  if (!data)
    return error ? (
      <div className="du">
        <p>{error}</p>
        <button onClick={retry}>Retry updates</button>
      </div>
    ) : (
      <p role="status">Loading updates…</p>
    );
  return (
    <section className="du">
      <h2 id="request-updates">My requests &amp; updates</h2>
      <button type="button" disabled={busy || refreshing} onClick={retry}>
        {refreshing ? "Refreshing…" : "Refresh"}
      </button>
      {error && <p role="alert">{error}</p>}
      <RequestActivity updates={data.updates} />
      <details id="seat-change">
        <summary>Request seat change</summary>
        {!data.allocated ? (
          <p>Request your first seat from the dashboard seat map.</p>
        ) : !data.shift ? (
          <p>Ask the admin to confirm your daily study timing.</p>
        ) : data.changes.some((c) => c.status === "Pending") ? (
          <p>A change request is awaiting approval.</p>
        ) : (
          <SeatChangeForm
            key={data.shift}
            shift={data.shift}
            busy={busy}
            act={act}
          />
        )}
      </details>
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
      {data.notices.length > 0 && (
        <details className="du-secondary">
          <summary>
            Notices &amp; offers <small>({data.notices.length})</small>
          </summary>
          <Notices rows={data.notices} />
        </details>
      )}
      <details className="du-secondary">
        <summary>Phone reminders</summary>
        <PushControl />
      </details>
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
export function AdminUpdates({ revision = 0 }) {
  const { data, error, busy, act, retry } = useUpdates(
    "/admin",
    true,
    false,
    revision,
  );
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
      <h3>Pending seat and shift changes</h3>
      {!data.changes.length && <p>No pending change requests.</p>}
      {data.changes.map((c) => (
        <article key={c._id}>
          <strong>
            {c.student?.fullName} · {c.student?.studentId} · {c.seatNumber}
          </strong>
          <p>
            {c.targetSeat ? (
              <>
                {c.seatNumber} → {c.targetSeatNumber} · {c.requested}
              </>
            ) : (
              <>
                {c.previous} → {c.requested}
              </>
            )}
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

import AdminNoticePanel from "./AdminNoticePanel";
import PhoneAlerts from "../../notifications/PhoneAlerts";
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
function SeatChangeForm({ shift, busy, act }) {
  const [query,setQuery] = useState("");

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
      <label>Find a seat<input type="search" placeholder="e.g. A003" value={query} onChange={event=>setQuery(event.target.value)} /></label>
    <label>Available seat · {shift}
        <select key={query} name="seatId"
          required
          defaultValue=""
          disabled={busy || !choices?.length}
        >
          <option value="">
            {choices === null && !error ? "Loading seats…" : "Choose a seat"}
          </option>
          {choices?.filter(seat => seat.seatNumber.toLowerCase().includes(query.trim().toLowerCase())).map(seat => (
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
    <section className="du du-student-feed">
      <header className="du-feed-header"><h2 id="request-updates">My requests &amp; updates</h2>
      <button type="button" disabled={busy || refreshing} onClick={retry}>
        {refreshing ? "Refreshing…" : "Refresh"}
      </button></header>
      <PhoneAlerts />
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
  const state = useUpdates("/admin", true, false, revision);
  return <AdminNoticePanel {...state} />;
}

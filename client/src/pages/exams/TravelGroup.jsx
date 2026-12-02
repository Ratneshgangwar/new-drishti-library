import { useState, useEffect, useCallback, useRef } from "react";
import api from "../../services/api";
import adminApi from "../../services/adminApi";

export function CentreReview({ revision }) {
  const [rows, setRows] = useState([]),
    [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const config = () => ({
    headers: {
      Authorization: "Bearer " + localStorage.getItem("library_admin_token"),
    },
  });
  const load = useCallback(async () => {
    const sequence = ++latest.current;
    setRefreshing(true);
    try {
      const response = await adminApi.get("/exams/centres/review", config());
      if (sequence !== latest.current) return;
      setRows(response.data.rows);
      setError("");
    } catch {
      if (sequence === latest.current) setError("Unable to load centres.");
    } finally { if (sequence === latest.current) setRefreshing(false); }
  }, []);
  useEffect(() => {
    load();
    return () => { latest.current++; };
  }, [load, revision]);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary>Travel group members ({rows.length}) · Verify exam centres ({rows.filter(r => !r.group.verifiedAt).length} pending)</summary>
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={refreshing} onClick={load}>{refreshing ? "Refreshing…" : "Refresh members"}</button>
      {!rows.length && <p>No students have joined yet.</p>}
      {rows.map((r) => (
        <form
          key={r.group.token}
          onSubmit={async (e) => {
            e.preventDefault();
            const code = new FormData(e.currentTarget).get("code");
            try {
              await adminApi.patch(
                "/exams/" + r._id + "/centre",
                { code, token: r.group.token },
                config(),
              );
              await load();
            } catch (err) {
              setError(
                err.response?.data?.message || "Unable to confirm centre.",
              );
            }
          }}
        >
          <p>
            {r.student?.fullName || "Former student"} · {r.student?.studentId} · {r.name} · {r.date} · {r.group.time} IST<br />
            {r.group.code ? "Centre code: " + r.group.code : "Awaiting verification"} {r.group.address}
          </p>
          <p>{r.group.verifiedAt ? "Admin verified" : "Awaiting admin verification"}</p>
          <label>
            Confirmed centre code
            <input required maxLength={80} defaultValue={r.group.code || ""} name="code" />
          </label>
          <button type="submit">{r.group.verifiedAt ? "Save centre code" : "Verify centre"}</button>
          <button type="button" onClick={async () => {
            if (!window.confirm("Remove " + (r.student?.fullName || "this student") + " from this travel group and revoke contact sharing?")) return;
            try {
              await adminApi.delete("/exams/centres/" + r._id + "/membership", { ...config(), data: { token: r.group.token } });
              await load();
            } catch (err) { setError(err.response?.data?.message || "Unable to remove membership."); }
          }}>Remove member</button>
        </form>
      ))}
    </details>
  );
}
export function useTravelGroup(id, revision) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const n = ++seq.current;
    setRefreshing(true);
    try {
      const r = await api.get("/exams/" + id + "/group");
      if (seq.current === n) {
        setData(r.data);
        setError("");
      }
    } catch (e) {
      if (seq.current === n) {
        setData(null);
        setError(e.response?.data?.message || "Unable to load group.");
      }
    } finally { if (seq.current === n) setRefreshing(false); }
  }, [id]);
  useEffect(() => {
    setData(null);
    load();
    const refresh = () => {
      if (!document.hidden) load();
    };
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      seq.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, revision]);
  async function act(method, path, body) {
    setBusy(true);
    try {
      await api.request({ method, url: "/exams/" + id + path, data: body });
      await load();
    } catch (e) {
      await load();
      setError(e.response?.data?.message || "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return { data, error, busy, act, load, refreshing };
}
export function TravelGroup({ exam, state }) {
  const { data, error, busy, act, load, refreshing } = state;
  return (
    <section>
      <h4>Same centre travel group</h4>
      {error && (
        <p role="alert">
          {error} <button onClick={load}>Refresh</button>
        </p>
      )}
      {!data ? (
        !error && <p>Loading…</p>
      ) : !data.group ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const input = Object.fromEntries(new FormData(e.currentTarget));
            act("put", "/group", { ...input, optIn: true });
          }}
        >
          <p>
            {exam.name} · {exam.date || "Set exam date first"}. Matching uses
            exam, date, centre code and reporting time.
          </p>
          <label>
            Admit card centre code
            <input name="code" maxLength={80} />
          </label>
          <label>
            Centre name and address (required without a code)
            <input name="address" maxLength={200} />
          </label>
          <label>
            Reporting time (IST)
            <input required type="time" name="time" />
          </label>
          <label>
            Starting bus stand (optional)
            <input name="stand" maxLength={100} />
          </label>
          <label>
            <span>
              <input required type="checkbox" /> Share my name and starting
              point with matching students.
            </span>
          </label>
          <button
            disabled={busy || !exam.date || exam.registration !== "Registered"}
          >
            Join travel group
          </button>
          {exam.registration !== "Registered" && (
            <p>Update form status to Registered to join.</p>
          )}
        </form>
      ) : (
        <>
          <p>
            {data.group.code
              ? "Centre " + data.group.code
              : "Centre address awaiting admin verification"}{" "}
            · Reporting {data.group.time} IST
          </p>
          <p role="status">Joined as {data.account?.name} · {data.account?.libraryId}</p>
          <p>{exam.name} · {exam.date} · {data.group.verifiedAt ? "Admin verified" : "Admin verification pending"}</p>
          <p>{data.peers.length ? data.peers.length + " matching students" : data.group.code
            ? "No other student has joined for this exam, date, centre and reporting time yet."
            : "Matching starts once the admin verifies the address and assigns a centre code."}</p>
          <button type="button" disabled={busy || refreshing} onClick={load}>{refreshing ? "Refreshing…" : "Refresh matches"}</button>
          {data.peers.length > 0 && <p>Send a connection request. Both students can see each other's mobile number once they agree.</p>}
          {data.peers.map((p) => {
            const contact = (action) =>
              act("post", "/contact", {
                mine: data.group.token,
                peer: p.id,
                token: p.token,
                action,
              });
            const confirmShare = (action) => {
              if (
                window.confirm(
                  "Share your registered mobile " +
                    data.masked +
                    " with " +
                    p.name +
                    " once both of you agree?",
                )
              )
                contact(action);
            };
            return (
              <article key={p.id}>
                <b>{p.name}</b>
                {p.stand && <p>Starting point · {p.stand}</p>}
                {p.status === "None" && (
                  <button
                    disabled={busy}
                    onClick={() => confirmShare("request")}
                  >
                    Connect
                  </button>
                )}
                {p.status === "Pending" &&
                  (p.incoming ? (
                    <>
                      <p>Contact request received</p>
                      <button
                        disabled={busy}
                        onClick={() => confirmShare("accept")}
                      >
                        Accept &amp; share mobile
                      </button>{" "}
                      <button
                        disabled={busy}
                        onClick={() => contact("decline")}
                      >
                        Decline
                      </button>
                    </>
                  ) : (
                    <>
                      <p>Awaiting consent</p>
                      <button
                        disabled={busy}
                        onClick={() => contact("disconnect")}
                      >
                        Cancel request
                      </button>
                    </>
                  ))}
                {p.status === "Accepted" && (
                  <>
                    <p>
                      Mobile · <a href={"tel:" + p.mobile}>{p.mobile}</a>
                    </p>
                    <button
                      disabled={busy}
                      onClick={() => contact("disconnect")}
                    >
                      Stop sharing
                    </button>
                  </>
                )}
                {p.status === "Declined" && <p>Request declined</p>}
              </article>
            );
          })}
          <button
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Leave this group and stop sharing contact details here?",
                )
              )
                act("delete", "/group");
            }}
          >
            Leave group
          </button>
        </>
      )}
    </section>
  );
}

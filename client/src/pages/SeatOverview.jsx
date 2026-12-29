import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { plans, shifts } from "./seatPlans";

export default function SeatOverview() {
  const [timing, setTiming] = useState(shifts[0][1]);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function load() {
      if (pending) return;
      pending = true;
      try {
        const { data } = await api.get("/seats/availability-summary", { signal: controller.signal });
        if (!Array.isArray(data.shifts)) throw new Error("Invalid seat counts");
        if (!controller.signal.aborted) { setRows(data.shifts); setError(false); }
      } catch {
        if (!controller.signal.aborted) { setError(true); setRows(null); }
      } finally { pending = false; }
    }
    load();
    const visible = () => { if (!document.hidden) load(); };
    const timer = setInterval(visible, 60000);
    document.addEventListener("visibilitychange", visible);
    return () => { controller.abort(); clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [refresh]);
  const count = rows?.find(row => row.shift === timing)?.count;
  let availability = "Checking seats…";
  if (Number.isInteger(count)) {
    availability = count === 0 ? "Full for this timing" : count <= 5
      ? "Only " + count + (count === 1 ? " seat left" : " seats left")
      : count + " seats available";
  } else if (error || rows) availability = "Live counts could not be loaded.";
  return <section className="seat-overview" aria-label="Fees and study timings">
    <div><h2>Monthly fees</h2>
      <dl>{plans.map(plan => <div key={plan.name}><dt>{plan.name}</dt><dd>{plan.price}<small> / month</small></dd></div>)}</dl>
      <Link to="/pricing">Seat Availability &amp; fees →</Link>
    </div>
    <div><h2>Seat Availability</h2>
      <label htmlFor="seat-overview-time">Check seats for your timing</label>
      <select id="seat-overview-time" value={timing} onChange={e => setTiming(e.target.value)}>
        {shifts.map(([name,time])=><option key={time} value={time}>{name} · {time}</option>)}
      </select>
      <p role="status" data-low={count > 0 && count <= 5}><span data-nosnippet="">{availability}</span></p>
      {error && <button type="button" onClick={()=>setRefresh(n=>n+1)}>Retry</button>}
      <Link to="/shifts">View all timings →</Link>
    </div>
  </section>;
}

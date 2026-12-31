import {useEffect,useState} from "react";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import {locationCheckIn} from "./locationCheckIn";
import "./attendance-status.css";

const detail = e => e.response?.data?.message || e.message || "Please try again.";
const states = {
  Present:"Your attendance has been marked for today.",
  Pending:"Your attendance is pending.",
  Upcoming:"Your shift has not started yet.",
  Leave:"Your leave is approved for today.",
  Closed:"The library is closed today.",
  Absent:"Your shift has ended. Attendance was not marked.",
  Unscheduled:"No attendance is scheduled for you today."
};
export function AttendanceHelp({reason}) {
  const [status,setStatus]=useState(""), [busy,setBusy]=useState(false), [sent,setSent]=useState(false);
  async function report() {
    setBusy(true);
    try {
      await api.post("/attendance/help",{reason:reason.slice(0,400)});
      setSent(true); setStatus("Request sent. An admin will review your attendance.");
    } catch(e) {setStatus(detail(e));}
    finally {setBusy(false);}
  }
  return <div className="attendance-assist">
    {!sent && <button type="button" disabled={busy} onClick={report}>I’m at the library and need check-in help</button>}
    <span role="status">{status}</span>
  </div>;
}
export function TodayAttendance() {
  const [state,setState]=useState(null), [error,setError]=useState(""), [failed,setFailed]=useState(""), [busy,setBusy]=useState(false), [revision,reload]=useState(0);
  useEffect(()=>{
    let active=true;
    async function load() {
      try {const {data}=await api.get("/attendance/today"); if(active){setState(data);setError("");}}
      catch(e){if(active)setError(detail(e));}
    }
    load();
    const refresh=()=>{if(!document.hidden)load();};
    const timer=setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    return ()=>{active=false; clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[revision]);
  async function check() {
    setBusy(true);setFailed("");
    try {const {day,shift,at}=await locationCheckIn();setState({day,shift,at,status:"Present"});reload(v=>v+1);}
    catch(e){setFailed(detail(e));}
    finally {setBusy(false);}
  }
  return <section className="today-attendance" aria-label="Today's attendance">
    <div><small>Today’s attendance</small>
      <h2 translate="no">{error ? "Attendance status unavailable." : state ? states[state.status] : "Checking your attendance…"}</h2>
      {state && !error && <span>{[state.at && new Date(state.at).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",minute:"2-digit"})+" IST",state.shift,state.day].filter(Boolean).join(" · ")}</span>}
    </div>
    {error ? <button onClick={()=>reload(v=>v+1)}>Retry</button> : state?.status==="Pending" && <button disabled={busy} onClick={check}>{busy?"Checking location…":"Mark today’s attendance"}</button>}
    {failed && state?.status==="Pending" && <div><p role="alert">{failed}</p><AttendanceHelp reason={failed}/></div>}
  </section>;
}
export function AdminHelp({revision,onRefresh}) {
  const [items,setItems]=useState([]), [error,setError]=useState(""), [busy,setBusy]=useState(false);
  const config=()=>({headers:{Authorization:"Bearer "+localStorage.getItem("library_admin_token")}});
  useEffect(()=>{
    let active=true;
    async function load(){try {const {data}=await adminApi.get("/attendance/help",config());if(active){setItems(data);setError("");}}catch(e){if(active)setError(detail(e));}}
    load();
    const timer=setInterval(load,60000);
    return ()=>{active=false;clearInterval(timer);};
  },[revision]);
  async function resolve(item,present) {
    if(!window.confirm((present?"Mark present: ":"Close without marking: ")+item.name+" · "+item.day+"?"))return;
    setBusy(true);
    try {await adminApi.post("/attendance/help/resolve",{id:item._id,present},config());onRefresh();}
    catch(e){setError(detail(e));}finally{setBusy(false);}
  }
  return <details className="attendance-assist" open={items.length>0 || Boolean(error)}>
    <summary>Check-in help requests ({items.length})</summary>{error && <p role="alert">{error}</p>}
    {!items.length && !error && <p>No pending requests.</p>}
    {items.map(item=><article key={item._id}><strong>{item.name} · {item.libraryId}</strong>
      <p>{item.day} · {item.shift} · Seat {item.seat || "unassigned"}</p><p>{item.reason}</p>
      <button disabled={busy} onClick={()=>resolve(item,true)}>Verify and mark present</button>
      <button disabled={busy} onClick={()=>resolve(item,false)}>Close request</button></article>)}
  </details>;
}

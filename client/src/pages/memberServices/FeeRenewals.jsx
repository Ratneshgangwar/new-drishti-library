import {useState} from "react";

export function DueSlip({student}) {
  const cycle = student.feeCycle;
  if (!["Due","Unpaid"].includes(cycle?.status)) return null;
  const amount = cycle.remaining || student.monthlyFeePaise;
  if (!amount) return <small>Set the monthly fee in the profile to share a due slip.</small>;
  const dates = new Intl.DateTimeFormat("en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
  const period = dates.formatRange(new Date(cycle.from), new Date(cycle.through));
  const fee = "\u20b9" + (amount / 100).toLocaleString("en-IN");
  const firstName = student.fullName.trim().split(/\s+/)[0];
  const text = [
    "*New Drishti Library | Fee Reminder*",
    "Dear " + firstName + ",",
    "Your library fee of *" + fee + "* for *" + period + "* is due. Please pay at the library reception by cash or UPI.",
    "If you do not receive your receipt after payment, please contact the library reception.",
    "Best wishes for your studies,\n*New Drishti Library*"
  ].join("\n\n");
  const phone = /^\d{10}$/.test(student.mobile) ? "91"+student.mobile : "";
  if (!phone) return <small>Check the student’s registered mobile number before sharing.</small>;
  return <div><a className="due-share" href={"https://wa.me/"+phone+"?text="+encodeURIComponent(text)} target="_blank" rel="noreferrer">Open student chat on WhatsApp</a><small>Send from the library account: +91 6394468584.</small></div>;
}

export default function FeeRenewals({students,onViewStudent}) {
  const [filter,setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const eligible = students.filter(s=>!["blocked","inactive"].includes(s.accountStatus));
  const filters = ["All","Paid","Due","Unpaid","Needs setup"];
  function matches(s,f) {
    const status = s.feeCycle?.status;
    return f==="All" || (f==="Needs setup" ? !["Paid","Due","Unpaid"].includes(status) || !s.monthlyFeePaise : status===f);
  }
  const term = query.trim().toLowerCase().replace(/\s+/g, " ");
  const phone = /^[+\d ()-]+$/.test(term) ? term.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "") : "";
  const found = eligible.filter(s => !term ||
    [s.fullName, s.studentId].some(value => String(value || "").toLowerCase().replace(/\s+/g, " ").includes(term)) ||
    (phone && String(s.mobile || "").includes(phone)));
  const rows = found.filter(s=>matches(s,filter));
  return <section><h3>Fees &amp; renewals</h3>
    <label htmlFor="fee-student-search">Search students</label>
    <input id="fee-student-search" type="search" placeholder="Name, student ID or mobile number"
      value={query} onChange={e=>setQuery(e.target.value)}
      style={{display:"block",width:"100%",maxWidth:"32rem",boxSizing:"border-box",minHeight:44,padding:"8px 12px",margin:"6px 0 14px",border:"1px solid #a7bdb1",borderRadius:9}}/>
    <div className="fee-filters" role="group" aria-label="Filter by fee status">{filters.map(f=>
      <button type="button" key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f} ({found.filter(s=>matches(s,f)).length})</button>)}</div>
    <ul className="ms-scroll">{rows.map(s=><li key={s._id}><div><strong>{s.fullName}</strong>
      <small>{s.studentId} · {s.feeCycle?.status}</small>
      {s.feeCycle?.from && <small>Due date · {s.feeCycle.from}</small>}
      <DueSlip student={s}/></div>
      <button onClick={()=>onViewStudent(s._id)}>Open profile</button></li>)}</ul>
    {!rows.length && <p role="status">{term ? "No matching students in this filter." : "No students in this filter."}</p>}
  </section>;
}

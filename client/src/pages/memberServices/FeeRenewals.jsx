import {useState} from "react";

export function DueSlip({student}) {
  const [deadline, setDeadline] = useState("");
  const cycle = student.feeCycle;
  if (!["Due", "Unpaid"].includes(cycle?.status)) return null;

  const amount = cycle.totalDue || cycle.remaining || student.monthlyFeePaise;
  if (!amount) return <small>पहले विद्यार्थी की मासिक फीस दर्ज करें।</small>;
  if (!/^\d{10}$/.test(student.mobile)) return <small>विद्यार्थी का मोबाइल नंबर जाँचें।</small>;

  const today = new Date(Date.parse(cycle.from) - cycle.days * 86400000).toISOString().slice(0, 10);
  const earliest = cycle.from > today ? cycle.from : today;
  const last = deadline || (cycle.from >= today ? cycle.from : "");
  const format = day => new Intl.DateTimeFormat("hi-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  }).format(new Date(day + "T00:00:00Z"));

  const fee = "₹" + (amount / 100).toLocaleString("en-IN");
  const text = last && last >= earliest ? [
    "प्रिय छात्र " + student.fullName.trim() + ",",
    cycle.from > today
      ? "New Drishti Library की आपकी अगली मासिक फीस " + fee + " की देय तारीख " + format(cycle.from) + " है।"
      : "New Drishti Library की आपकी कुल बकाया फीस " + fee + " है। पहली बकाया अवधि " + format(cycle.from) + " से शुरू हुई थी।",
    "असुविधा से बचने और अपनी सीट सुनिश्चित रखने के लिए कृपया " + format(last) + " तक अपनी बकाया राशि जमा करा दें।",
    "भुगतान के बाद रसीद अवश्य प्राप्त करें या स्क्रीनशॉट भेजें।",
    "सादर,\nप्रबंधन टीम, New Drishti Library\n6394468584"
  ].join("\n\n") : "";

  return <div className="fee-reminder-fields">
    <label>भुगतान की अंतिम तारीख
      <input type="date" min={earliest} value={last}
        onChange={e => setDeadline(e.target.value)} />
    </label>
    {text ? (
      <a className="due-share"
        href={"https://wa.me/91" + student.mobile + "?text=" + encodeURIComponent(text)}
        target="_blank" rel="noreferrer">WhatsApp पर रिमाइंडर भेजें</a>
    ) : (
      <small>कृपया {format(earliest)} या उसके बाद की अंतिम तारीख चुनें।</small>
    )}
  </div>;
}

export default function FeeRenewals({students,onViewStudent}) {
  const [filter,setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const eligible = students.filter(s=>!["blocked","inactive"].includes(s.accountStatus));
  const filters = ["All","Paid","Due","Unpaid","Needs setup"];
  function statusOf(s) {
    const status = s.feeCycle?.status;
    return s.joiningDate && s.monthlyFeePaise && ["Paid","Due","Unpaid"].includes(status) ? status : "Needs setup";
  }
  const matches = (s,f) => f==="All" || statusOf(s)===f;
  const term = query.trim().toLowerCase().replace(/\s+/g, " ");
  const phone = /^[+\d ()-]+$/.test(term) ? term.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "") : "";
  const found = eligible.filter(s => !term ||
    [s.fullName, s.studentId].some(value => String(value || "").toLowerCase().replace(/\s+/g, " ").includes(term)) ||
    (phone && String(s.mobile || "").includes(phone)));
  const rows = found.filter(s=>matches(s,filter));
  return <section className="fee-paper fee-directory">
    <div className="fee-section-head"><h3>Student fees</h3><span className="fee-count">{rows.length} / {eligible.length}</span></div>
    <label htmlFor="fee-student-search">Search students</label>
    <input id="fee-student-search" type="search" placeholder="Name, student ID or mobile number" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="fee-filters" role="group" aria-label="Filter by fee status">{filters.map(f=>
      <button type="button" key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}><span>{f}</span> <b>{found.filter(s=>matches(s,f)).length}</b></button>)}</div>
    <ul className="fee-student-list">{rows.map(s=><li key={s._id}>
      <div className="fee-student-name"><strong>{s.fullName}</strong><small>{s.studentId}</small></div>
      <div className="fee-student-balance"><span className="fee-status" data-status={statusOf(s)}>{statusOf(s)}</span>
        {s.feeCycle?.monthsDue > 0 && <small>₹{(s.feeCycle.totalDue/100).toLocaleString("en-IN")} <span>outstanding</span></small>}
        {s.feeCycle?.from && statusOf(s)!=="Needs setup" && <small><span>Due date</span> · {s.feeCycle.from}</small>}
      </div>
      <button type="button" onClick={()=>onViewStudent(s._id)}>Open profile</button>
      {["Due","Unpaid"].includes(statusOf(s)) && <details className="fee-remind"><summary>Fee reminder</summary><DueSlip student={s}/></details>}
    </li>)}</ul>
    {!rows.length && <p className="fee-empty" role="status">{term ? "No matching students in this filter." : "No students in this filter."}</p>}
  </section>;
}

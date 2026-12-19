import "./profileAccounts.css";

const rupees = paise => (paise / 100).toLocaleString("en-IN", {style:"currency",currency:"INR"});

export default function FeeSummary({periods,cycle}) {
  return <section className="profile-account"><h3>Fees &amp; paid periods</h3>
    <p><strong>{cycle?.status==="Unpaid" ? "Unpaid since "+cycle.from : cycle?.status==="Due" ? "Fees due on "+cycle.from : cycle?.status==="Paid" ? "Next fee due on "+cycle.from : cycle?.status || "Loading fee details"}</strong></p>
    {cycle?.monthsDue > 0 && <p><strong>Outstanding: {rupees(cycle.totalDue)}</strong> · {cycle.monthsDue} fee period(s)</p>}
    {!periods?.length ? <p>No fee periods recorded.</p> : <>
      <p>Received <strong>{rupees(periods.reduce((n,p)=>n+p.paid,0))}</strong></p>
      <ul className="fee-periods">{periods.map(p => <li key={p.from}>
        <strong>{p.from} to {p.through}</strong>
        <span>{p.due ? (p.paid ? "Partly paid" : "Unpaid") : "Fully paid"}</span>
        <small>Received {rupees(p.paid)}{p.due > 0 ? " · Remaining balance "+rupees(p.due) : ""}</small>
      </li>)}</ul>
    </>}
  </section>;
}

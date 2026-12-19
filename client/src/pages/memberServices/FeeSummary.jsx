import "./profileAccounts.css";

const rupees = paise => (paise / 100).toLocaleString("en-IN", {style:"currency",currency:"INR"});

export default function FeeSummary({periods = [], cycle, monthlyFeePaise}) {
  const needsSetup = !cycle || cycle.status === "Joining date needed" || (monthlyFeePaise === null && !cycle.maxPayment);
  const needsReview = cycle?.status === "Review existing coverage";
  const paid = periods.reduce((sum, period) => sum + period.paid, 0);
  const showBalance = Number.isFinite(cycle?.totalDue) && ((!needsSetup && !needsReview) || cycle.totalDue > 0);
  return <section className="profile-account fee-summary">
    <h3>Fee balance</h3>
    <dl>
      {monthlyFeePaise > 0 && <div><dt>Monthly fee</dt><dd>{rupees(monthlyFeePaise)}</dd></div>}
      {periods.length > 0 && <div><dt>Total paid</dt><dd>{rupees(paid)}</dd></div>}
      {showBalance && <div><dt>Outstanding balance</dt><dd>{rupees(cycle.totalDue)}</dd></div>}
      {cycle?.from && !needsSetup && !needsReview && <div><dt>{cycle.status === "Unpaid" ? "Unpaid since" : "Due date"}</dt><dd><time dateTime={cycle.from}>{cycle.from}</time></dd></div>}
    </dl>
    {needsSetup && <p>Reception needs to set your joining date and monthly fee.</p>}
    {needsReview && <p>Reception is reviewing the dates on your fee records.</p>}
    {cycle?.monthsDue > 0 && <p><span>Unpaid or partly paid periods</span> · {cycle.monthsDue}</p>}
    {periods.length > 0 && <details><summary><span>Fee periods</span> ({periods.length})</summary>
      <ul className="fee-periods">{periods.map(p => <li key={p.from}>
        <strong>{p.from} to {p.through}</strong>
        <span className="fee-period-status" data-status={p.due ? (p.paid ? "partial" : "unpaid") : "paid"}>{p.due ? (p.paid ? "Partly paid" : "Unpaid") : "Fully paid"}</span>
        <dl className="fee-period-amounts"><div><dt>Received</dt><dd>{rupees(p.paid)}</dd></div><div><dt>Remaining balance</dt><dd>{rupees(p.due)}</dd></div></dl>
      </li>)}</ul>
    </details>}
  </section>;
}

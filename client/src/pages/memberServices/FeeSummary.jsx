import "./profileAccounts.css";

const rupees = paise => (paise / 100).toLocaleString("en-IN", {style:"currency",currency:"INR"});

export default function FeeSummary({periods = [], cycle, monthlyFeePaise}) {
  const needsSetup = !cycle || cycle.status === "Joining date needed" || (monthlyFeePaise === null && !cycle.maxPayment);
  const needsReview = cycle?.status === "Review existing coverage";
  const paid = periods.reduce((sum, period) => sum + period.paid, 0);
  const showBalance = Number.isFinite(cycle?.totalDue) && ((!needsSetup && !needsReview) || cycle.totalDue > 0);
  return <section className="profile-account fee-summary">
    <h3>Your fee summary</h3>
    {showBalance && <div className="fee-due-hero"><span>{cycle.totalDue > 0 ? "Left to pay" : "Outstanding balance"}</span>
      <strong>{rupees(cycle.totalDue)}</strong>
      {cycle.monthsDue > 0 && <small>Across {cycle.monthsDue} {cycle.monthsDue === 1 ? "fee period" : "fee periods"}</small>}
    </div>}
    <dl>
      {monthlyFeePaise > 0 && <div><dt>Monthly fee</dt><dd>{rupees(monthlyFeePaise)}</dd></div>}
      {periods.length > 0 && <div><dt>Paid across fee periods</dt><dd>{rupees(paid)}</dd></div>}
      {cycle?.from && !needsSetup && !needsReview && <div><dt>{cycle.status === "Unpaid" ? "Unpaid since" : "Due date"}</dt><dd><time dateTime={cycle.from}>{cycle.from}</time></dd></div>}
    </dl>
    {needsSetup && <p>Reception needs to set your joining date and monthly fee.</p>}
    {needsReview && <p>Reception is reviewing the dates on your fee records.</p>}
    {periods.length > 0 && <details><summary><span>Payment breakdown by period</span> ({periods.length})</summary>
      <ul className="fee-periods">{periods.map(p => <li key={p.from}>
        <strong>{p.from} to {p.through}</strong>
        <span className="fee-period-status" data-status={p.due ? (p.paid ? "partial" : "unpaid") : "paid"}>{p.due ? (p.paid ? "Partly paid" : "Unpaid") : "Fully paid"}</span>
        <dl className="fee-period-amounts"><div><dt>Received</dt><dd>{rupees(p.paid)}</dd></div><div><dt>Remaining balance</dt><dd>{rupees(p.due)}</dd></div></dl>
      </li>)}</ul>
    </details>}
  </section>;
}

const money = (paise) =>
  (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });

const localDate = (stamp) =>
  new Date(new Date(stamp).getTime() + 19800000).toISOString().slice(0, 10);
export function ReceiptList({ rows, onOpen, act, busy }) {
  return rows.length ? (
    <ul className="profile-receipts">
      {rows.map((r) => (
        <li key={r._id}>
          <div>
            <strong>
              {money(r.amountPaise)} · {r.mode}
            </strong>
            <small>
              {r.name} · {r.from} to {r.through}
            </small>
          </div>
          <div className="receipt-buttons"><button type="button" onClick={() => onOpen(r)}>
            View receipt
          </button>
          {act && ["Cash","UPI"].includes(r.mode) && <button type="button" disabled={busy} onClick={() => {
            const reason = window.prompt("Cancel " + r.name + "’s receipt for " + money(r.amountPaise) + " (" + r.from + " to " + r.through + ")? This removes paid coverage for this receipt. Enter a reason.");
            if (reason?.trim()) act("delete", "/records/fees/" + r._id, { reason: reason.trim() });
          }}>Cancel receipt</button>}</div>
        </li>
      ))}
    </ul>
  ) : (
    <p>No receipts recorded.</p>
  );
}
export function ReceiptView({ r, close }) {
  return (
    <article className="ms-receipt">
      <h2>New Drishti Library</h2>
      <h3>Fees receipt</h3>
      <dl>
        {Object.entries({
          "Receipt number": "NDL-" + r._id.toUpperCase(),
          Student: r.name,
          "Student ID": r.libraryId,
          "Received on": localDate(r.createdAt),
          "Payment mode": r.mode,
          "Paid period": r.from + " to " + r.through,
          "Amount received": money(r.amountPaise),
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {r.allocations?.length > 0 && <ul aria-label="Payment by fee period">{r.allocations.map(p =>
        <li key={p.from}>{p.from} to {p.through} · {money(p.amountPaise)}</li>)}</ul>}
      {r.upiReference && <p>UPI reference (UTR): {r.upiReference}</p>}
      {r.unappliedPaise > 0 && <p>Unallocated payment: {money(r.unappliedPaise)}. Contact reception with this receipt.</p>}
      <div className="ms-actions">
        <button onClick={() => window.print()}>Print / Save PDF</button>
        <button onClick={close}>Close receipt</button>
      </div>
    </article>
  );
}

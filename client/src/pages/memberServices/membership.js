const addDays = (d, n) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export function membership(receipts, today) {
  const ordered = [...receipts].sort((a, b) => a.from.localeCompare(b.from));
  let end = "";
  for (const r of ordered) {
    if (r.through < today) continue;
    if (r.from > (end ? addDays(end, 1) : today)) break;
    end = r.through;
  }
  if (end)
    return {
      label: "Paid till " + end,
      group: end <= addDays(today, 7) ? "Renewing soon" : "Paid",
    };
  const last = ordered.filter((r) => r.through < today).at(-1);
  return {
    label: last
      ? "Due since " + addDays(last.through, 1)
      : "No current payment",
    group: "Due",
  };
}

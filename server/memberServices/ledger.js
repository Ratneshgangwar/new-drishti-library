const { Receipt, FeeCharge } = require("./models");

// Receipts created before charges were introduced represented fully paid periods.
function summarize(receipts, charges) {
  const periods = new Map();
  const key = (r) => [r.student, r.from, r.through].join("/");
  for (const c of charges) {
    periods.set(key(c), { student: c.student, from: c.from, through: c.through, billed: c.amountPaise, paid: 0 });
  }
  for (const r of receipts) {
    if (r.voidedAt) continue;
    const k = key(r);
    const p = periods.get(k) || { student: r.student, from: r.from, through: r.through, billed: null, paid: 0 };
    p.paid += r.amountPaise;
    periods.set(k, p);
  }
  return [...periods.values()].map(p => ({
    ...p, billed: p.billed ?? p.paid, due: Math.max(0, (p.billed ?? p.paid) - p.paid),
  })).sort((a,b) => b.from.localeCompare(a.from));
}

async function ledger(filter) {
  const [payments, charges] = await Promise.all([
    Receipt.find({ ...filter, voidedAt: null }).select("student from through amountPaise").lean(),
    FeeCharge.find(filter).lean(),
  ]);
  return summarize(payments, charges);
}

async function coverage(filter) {
  return (await ledger(filter)).filter(p => p.due === 0 && p.paid > 0);
}

module.exports = { summarize, ledger, coverage };

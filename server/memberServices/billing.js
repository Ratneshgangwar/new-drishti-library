const { monthlyCycles } = require("./monthlyCycle");

const invalid = message => Object.assign(new Error(message), {status:400});

function feeAccount(student, posted, today) {
  let cycle;
  const periods = [...posted];
  const outstanding = [];
  const byPeriod = new Map(posted.map(p => [p.from+"/"+p.through,p]));
  for (const cursor of monthlyCycles(student.joiningDate,posted,today)) {
    cycle ??= cursor;
    if (!cursor.from || cursor.status === "Review existing coverage") break;
    const existing = byPeriod.get(cursor.from+"/"+cursor.through);
    const billed = existing?.billed ?? student.monthlyFeePaise;
    if (!billed) break;
    const period = {from:cursor.from, through:cursor.through, billed, paid:existing?.paid || 0};
    period.due = billed - period.paid;
    if (cursor.from > today) {
      if (!outstanding.length) outstanding.push(period); // one advance period
      break;
    }
    outstanding.push(period);
    if (!existing) periods.push(period);
  }
  const arrears = periods.filter(p => p.due > 0 && p.from <= today);
  const totalDue = arrears.reduce((sum,p) => sum+p.due, 0);
  return {
    periods:periods.sort((a,b) => b.from.localeCompare(a.from)),
    cycle:{...cycle, totalDue, monthsDue:arrears.length,
      maxPayment:outstanding.reduce((sum,p) => sum+p.due,0),
      paidCurrent:posted.some(p => p.from <= today && today <= p.through && p.paid > 0 && (!student.fullFeeBeforeSeat || p.due === 0))},
    outstanding
  };
}

function amountInPaise(value) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(String(value)) || Number(value) <= 0)
    throw invalid("Enter a positive amount with up to two decimal places.");
  return Math.round(Number(value)*100);
}

function allocatePayment(periods, amount) {
  let left = amount;
  const allocations = [];
  for (const p of periods) {
    if (!left) break;
    const amountPaise = Math.min(left, p.due);
    allocations.push({from:p.from, through:p.through, billed:p.billed, amountPaise});
    left -= amountPaise;
  }
  if (left || !allocations.length) throw invalid("Payment exceeds the amount available to collect. Refresh fees.");
  return allocations;
}
module.exports = {feeAccount, amountInPaise, allocatePayment};

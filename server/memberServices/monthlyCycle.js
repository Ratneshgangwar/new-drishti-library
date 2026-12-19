const DAY = 86400000;
function boundary(joined, offset) {
  const [year, month, day] = joined.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + offset, Math.min(day, last))).toISOString().slice(0,10);
}
const shiftDay = (date,days) => new Date(Date.parse(date)+days*DAY).toISOString().slice(0,10);
function* monthlyCycles(joined, periods, today) {
  if (!joined) {
    yield {status:"Joining date needed"};
    return;
  }
  const sorted = [...periods].sort((a,b)=>a.from.localeCompare(b.from));
  let i = 0;
  for (let month=0; ; month++) {
    let from = boundary(joined,month);
    const next = boundary(joined,month+1), through = shiftDay(next,-1);
    // Keep the inclusive last day on old receipts even when the joining day changes.
    while (i < sorted.length && from <= through) {
      const p = sorted[i];
      if (p.through < from) { i++; continue; }
      if (p.from > through) break;
      if (p.from > from || (p.due && (p.from !== from || p.through !== through))) {
        yield {status:"Review existing coverage",from,through,next};
        return;
      }
      if (p.due) break;
      from = shiftDay(p.through,1);
      if (p.through <= through) i++;
    }
    if (from > through) continue;
    const days = (Date.parse(from)-Date.parse(today))/DAY;
    const status = days < 0 ? "Unpaid" : days <= 3 ? "Due" : "Paid";
    yield {status,from,through,next,days,remaining:sorted[i]?.from===from ? sorted[i].due || null : null};
  }
}
function monthlyCycle(joined, periods, today) {
  return monthlyCycles(joined, periods, today).next().value;
}
function reminder(cycle, student) {
  const d = cycle.days;
  if (!(d >= -2 && d <= 3)) return null;
  const stage = d > 0 ? "soon" : String(-d);
  const when = d > 0 ? "will be due on "+cycle.from : d === 0 ? "are due today" : "were due on "+cycle.from;
  const amount = cycle.remaining || student.monthlyFeePaise;
  return {tag:"fees-"+cycle.from+"-"+stage, url:"/member-services",
    text:"Dear "+student.fullName+", your New Drishti Library fees"+(amount ? " (₹"+(amount/100).toLocaleString("en-IN")+")" : "")+" "+when+" for "+cycle.from+" to "+cycle.through+". Please pay at library reception."};
}
module.exports = {monthlyCycle,monthlyCycles,reminder};

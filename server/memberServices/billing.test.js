const test = require("node:test");
const assert = require("node:assert/strict");
const { feeAccount, allocatePayment, amountInPaise } = require("./billing");
const { summarize } = require("./ledger");

const student = { joiningDate: "2026-01-15", monthlyFeePaise: 70000 };
const first = {student:"s", from:"2026-01-15", through:"2026-02-14"};
const billed = {...first, amountPaise:70000};
const receipt = {...first, amountPaise:50000, allocations:[{...first, amountPaise:50000}]};

test("partial fees keep the remaining balance and seat eligibility for this month", () => {
  const {periods, cycle} = feeAccount(student,summarize([receipt],[billed]),"2026-02-01");
  assert.equal(periods[0].paid,50000);
  assert.equal(cycle.totalDue,20000);
  assert.equal(cycle.paidCurrent,true);
});

test("three unpaid periods accrue and a payment settles the oldest first", () => {
  const account = feeAccount(student,[],"2026-03-22");
  assert.equal(account.cycle.totalDue,210000);
  assert.equal(account.cycle.monthsDue,3);
  const parts = allocatePayment(account.outstanding,90000);
  assert.deepEqual(parts.map(p=>p.amountPaise),[70000,20000]);
  const charges = parts.map(p=>({...p,student:"s",amountPaise:p.billed}));
  const after = feeAccount(student,summarize([{student:"s",allocations:parts}],charges),"2026-03-22");
  assert.equal(after.cycle.totalDue,120000);
  assert.equal(after.cycle.paidCurrent,false);
});

test("voided and unallocated receipts cannot provide coverage", () => {
  const posted = summarize([{...receipt,voidedAt:new Date()}, {...receipt,allocations:[]}],[billed]);
  const {cycle} = feeAccount(student,posted,"2026-01-30");
  assert.equal(cycle.totalDue,70000);
  assert.equal(cycle.paidCurrent,false);
});

test("old receipts without allocations preserve their original coverage", () => {
  const account = feeAccount(student,summarize([billed],[]),"2026-01-31");
  assert.equal(account.cycle.totalDue,0);
  assert.equal(account.cycle.paidCurrent,true);
  assert.equal(account.outstanding[0].from,"2026-02-15");
});

test("end-of-month boundaries and stored charges survive a rate change", () => {
  const endMonth = {joiningDate:"2026-01-31",monthlyFeePaise:80000};
  const old = {student:"s",from:"2026-01-31",through:"2026-02-27",amountPaise:70000};
  const {outstanding,cycle} = feeAccount(endMonth,summarize([], [old]),"2026-02-28");
  assert.deepEqual(outstanding.map(p=>p.through),["2026-02-27","2026-03-30"]);
  assert.equal(cycle.totalDue,150000);
});

test("amounts must be positive paise and cannot exceed collectible balance", () => {
  assert.equal(amountInPaise("500.11"),50011);
  for (const bad of ["0","-1","0.001","1e2"]) assert.throws(()=>amountInPaise(bad));
  assert.throws(()=>allocatePayment([{due:70000}],70001));
});

test("new registration needs a fully settled current period for seat eligibility", () => {
  const enrolled = {...student,fullFeeBeforeSeat:true};
  const period = {from:"2026-01-15",through:"2026-02-14",billed:70000,paid:50000,due:20000};
  for (const [periods,expected] of [[[],false],[[period],false],[[{...period,paid:70000,due:0}],true]]) {
    assert.equal(feeAccount(enrolled,periods,"2026-02-01").cycle.paidCurrent,expected);
  }
  assert.equal(feeAccount(student,[period],"2026-02-01").cycle.paidCurrent,true);
});

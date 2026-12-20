const mongoose = require("mongoose");
const Student = require("../models/Student");
const { Receipt, FeeCharge } = require("./models");
const { ledger } = require("./ledger");
const { dateAt } = require("../attendance/calendar");
const { feeAccount, allocatePayment } = require("./billing");
const problem = (status, message) => Object.assign(new Error(message), {status});

async function requireSeatPayment(student, session) {
  const id = student._id;
  if (student.fullFeeBeforeSeat) {
    const {cycle} = await quote(student, session);
    if (!cycle.paidCurrent) throw problem(403, "Pay the full fee for your current monthly period before requesting a seat.");
    return;
  }
  const today = dateAt(Date.now());
  const coversToday = {from:{$lte:today}, through:{$gte:today}, amountPaise:{$gt:0}};
  const paid = await Receipt.exists({student:id, voidedAt:null, $or:[
    {allocations:{$elemMatch:coversToday}},
    {allocations:{$exists:false}, ...coversToday}
  ]}).session(session);
  if (!paid) throw problem(403,"Record a payment for the current fee period before requesting a seat.");
}

async function quote(student, session) {
  const posted = await ledger({student:student._id}, session);
  return feeAccount(student, posted, dateAt(Date.now()));
}

// All collection paths lock the same student before reading balances or writing receipts.
function recordPayment(input) {
  return mongoose.connection.transaction(session => recordInSession(input, session));
}

async function recordInSession({id, amount, mode, requestId, actor, from, through, expectedBalance, claim, upiReference}, session) {
  const s = await Student.findOneAndUpdate({_id:id,role:"student"}, {$inc:{__v:1}}, {session,new:true});
  if (!s) throw problem(404,"Student not found.");
  const prior = await Receipt.findOne({requestId}).session(session);
  if (prior) {
    if (prior.voidedAt || String(prior.student)!==String(id) || prior.amountPaise!==amount || prior.mode!==mode || prior.upiReference!==upiReference ||
        (!claim && (prior.from!==from || (prior.allocations?.[0]?.through ?? prior.through)!==through)))
      throw problem(409,"Payment details have changed. Check the receipts before retrying.");
    return prior;
  }
  const {outstanding,cycle,periods} = await quote(s,session);
  let parts;
  if (claim) {
    // A counter payment or a fee-settings edit can happen before reception verifies the UTR.
    // Retain the bank-confirmed amount on the receipt even if it can no longer settle the quoted period.
    const candidates = [...periods,...outstanding];
    parts = claim.allocations.flatMap(quoted => {
      const p = candidates.find(row=>row.from===quoted.from && row.through===quoted.through);
      if (!p || !p.due || p.billed!==quoted.billed) return [];
      return [{from:p.from,through:p.through,billed:p.billed,amountPaise:Math.min(p.due,quoted.amountPaise)}];
    });
  } else {
    if (cycle.from!==from || cycle.through!==through ||
        (expectedBalance != null && expectedBalance!==cycle.maxPayment))
      throw problem(409,"The fee balance changed. Refresh the profile before recording payment.");
    parts = allocatePayment(outstanding,amount);
  }
  for (const p of parts) {
    await FeeCharge.updateOne({student:id,from:p.from,through:p.through},
      {$setOnInsert:{amountPaise:p.billed}}, {upsert:true,session});
  }
  const original = claim?.allocations ?? parts;
  const unappliedPaise = amount-parts.reduce((n,p)=>n+p.amountPaise,0);
  const [receipt] = await Receipt.create([{
    student:id, receivedBy:actor, name:s.fullName, libraryId:s.studentId, mode,
    from:original[0].from, through:original.at(-1).through, requestId,
    amountPaise:amount, allocations:parts, unappliedPaise, upiReference
  }],{session});
  return receipt;
}
module.exports = {quote, recordPayment, recordInSession, requireSeatPayment, problem};

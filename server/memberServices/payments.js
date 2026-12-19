const mongoose = require("mongoose");
const Student = require("../models/Student");
const { Receipt, FeeCharge } = require("./models");
const { ledger } = require("./ledger");
const { dateAt } = require("../attendance/calendar");
const { feeAccount, allocatePayment } = require("./billing");
const problem = (status, message) => Object.assign(new Error(message), {status});

async function requireSeatPayment(id, session) {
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
async function recordPayment({id, amount, mode, requestId, actor, from, through, expectedBalance, order, paymentId}) {
  return mongoose.connection.transaction(async session => {
    const s = await Student.findOneAndUpdate({_id:id,role:"student"}, {$inc:{__v:1}}, {session,new:true});
    if (!s) throw problem(404,"Student not found.");
    const prior = await Receipt.findOne({requestId}).session(session);
    if (prior) {
      if (prior.voidedAt || String(prior.student)!==String(id) || prior.amountPaise!==amount || prior.mode!==mode ||
          (order ? prior.providerPaymentId!==paymentId : prior.from!==from || (prior.allocations?.[0]?.through ?? prior.through)!==through))
        throw problem(409,"Payment details have changed. Check the receipts before retrying.");
      return prior;
    }
    const {outstanding,cycle,periods} = await quote(s,session);
    let parts;
    if (order) {
      // A counter payment or a fee-settings edit can happen while Checkout is open.
      // Retain captured money on the receipt even if it can no longer settle the quoted period.
      const candidates = [...periods,...outstanding];
      parts = order.allocations.flatMap(quoted => {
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
    const original = order?.allocations ?? parts;
    const unappliedPaise = amount-parts.reduce((n,p)=>n+p.amountPaise,0);
    const [receipt] = await Receipt.create([{
      student:id, receivedBy:actor, name:s.fullName, libraryId:s.studentId, mode,
      from:original[0].from, through:original.at(-1).through, requestId,
      amountPaise:amount, allocations:parts, unappliedPaise, providerPaymentId:paymentId
    }],{session});
    return receipt;
  });
}
module.exports = {quote, recordPayment, requireSeatPayment, problem};

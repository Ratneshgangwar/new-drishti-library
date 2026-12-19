const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Student = require("../models/Student");
const Seat = require("../models/Seat");
const SeatRequest = require("../models/SeatRequest");
const {Receipt} = require("../memberServices/models");
const {dateAt} = require("../attendance/calendar");
const {requestSeat} = require("./seatRequestController");

test("seat request checks current, non-cancelled fees before creating the request", async t => {
  const session = {};
  const today = dateAt(Date.now());
  let hasPayment = false, requests = 0;
  const inSession = result => ({session:async s=>{assert.equal(s,session);return result;}});
  t.mock.method(mongoose.connection,"transaction",async fn=>fn(session));
  t.mock.method(Student,"findByIdAndUpdate",async()=>({_id:"student",accountStatus:"active",preferredShift:"24 Hours"}));
  t.mock.method(SeatRequest,"exists",()=>inSession(null));
  t.mock.method(Receipt,"exists",filter=>{
    assert.equal(filter.student,"student");
    assert.equal(filter.voidedAt,null);
    const rule = {from:{$lte:today},through:{$gte:today},amountPaise:{$gt:0}};
    assert.deepEqual(filter.$or,[{allocations:{$elemMatch:rule}},{allocations:{$exists:false},...rule}]);
    return inSession(hasPayment);
  });
  t.mock.method(Seat,"findById",()=>inSession({_id:"seat",status:"AVAILABLE"}));
  t.mock.method(SeatRequest,"create",async()=>{requests++;return [{populate:async()=>{}}];});
  const res = {status(code){this.code=code;return this;},json(data){this.body=data;return this;}};
  const req = {user:{id:"student"},body:{seatId:"seat",shift:"24 Hours"}};
  await requestSeat(req,res);
  assert.equal(res.code,403);
  assert.equal(requests,0);
  hasPayment = true;
  await requestSeat(req,res);
  assert.equal(res.code,201);
  assert.equal(requests,1);
});

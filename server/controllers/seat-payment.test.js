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

test("admin can directly assign an available seat without recording a payment", async t => {
  const {assignDailySeat} = require("./seatController");
  const {Period} = require("../attendance/store");
  const {Queue} = require("../memberServices/models");
  const shift = "24 Hours";
  const session = {};
  const inSession = value => ({session: async () => value});
  const student = {_id:"student", role:"student", accountStatus:"active", fullFeeBeforeSeat:true, save:async()=>{}};
  const seat = {_id:"seat", seatNumber:"A001", status:"AVAILABLE", allocations:[], save:async()=>{}};
  t.mock.method(mongoose.connection, "transaction", fn => fn(session));
  t.mock.method(Student, "findOne", () => inSession(student));
  t.mock.method(Seat, "findById", () => inSession(seat));
  t.mock.method(Period, "findOne", () => inSession({shift}));
  t.mock.method(Queue, "deleteOne", async () => ({}));
  t.mock.method(SeatRequest, "findOneAndUpdate", async () => null);
  const log = t.mock.method(SeatRequest, "create", async () => []);
  t.mock.method(SeatRequest, "updateMany", async () => ({}));
  const payment = t.mock.method(require("../memberServices/payments"), "requireSeatPayment", async () => {
    throw new Error("No fees have been paid");
  });
  const res = {json(body){this.body=body;},status(){return this;}};
  await assignDailySeat({user:{id:"admin",role:"admin"},body:{studentId:"student",seatId:"seat",shift}}, res);
  assert.equal(res.body.success,true);
  assert.equal(student.seat,seat._id);
  assert.deepEqual(seat.allocations,[{student:student._id,shift}]);
  assert.equal(log.mock.calls[0].arguments[0][0].reviewedBy,"admin");
  assert.equal(payment.mock.callCount(),0);
});

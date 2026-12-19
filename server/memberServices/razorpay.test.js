const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createHmac } = require("node:crypto");
const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const Student = require("../models/Student");
const {Receipt,FeeCharge,PaymentOrder} = require("./models");
const {dateAt} = require("../attendance/calendar");
const {quote,recordPayment} = require("./payments");
const {router,webhook} = require("./razorpay");

test("checkout, signed capture and callback share one receipt, even after a retry", async t => {
  const env = {JWT_SECRET:"test-session",RAZORPAY_KEY_ID:"rzp_test_local",
    RAZORPAY_KEY_SECRET:"test-api",RAZORPAY_WEBHOOK_SECRET:"test-webhook"};
  for (const [key,value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(()=>{if(previous===undefined) delete process.env[key]; else process.env[key]=previous;});
  }
  const student = {_id:"s",role:"student",accountStatus:"active",fullName:"Example Student",
    studentId:"LIBTEST",joiningDate:dateAt(Date.now()),monthlyFeePaise:70000};
  const receipts = [], charges = [], orders = [];
  const query = value => ({select(){return this;},session(){return this;},lean:async()=>value});
  t.mock.method(mongoose.connection,"transaction", async fn=>fn({}));
  t.mock.method(Student,"findById",()=>query(student));
  t.mock.method(Student,"findOne",async()=>student);
  t.mock.method(Student,"findOneAndUpdate",async()=>student);
  t.mock.method(Receipt,"find",()=>query(receipts));
  t.mock.method(Receipt,"findOne",({requestId})=>({session:async()=>receipts.find(r=>r.requestId===requestId)}));
  t.mock.method(Receipt,"create",async ([r])=>{const doc = {...r,_id:"r"+receipts.length}; receipts.push(doc);return [doc];});
  t.mock.method(FeeCharge,"find",()=>query(charges));
  t.mock.method(FeeCharge,"updateOne",async(filter,update)=>{
    if (!charges.some(c=>c.from===filter.from)) charges.push({...filter,...update.$setOnInsert});
  });
  t.mock.method(PaymentOrder,"create",async row=>orders.push(row));
  t.mock.method(PaymentOrder,"findOne",filter=>query(orders.find(o=>o.orderId===filter.orderId && (!filter.student || o.student===filter.student))));

  const payment = {id:"pay_sample",order_id:"order_sample",amount:50000,currency:"INR",status:"captured"};
  const http = global.fetch;
  t.mock.method(global,"fetch", async (url,init)=>{
    if (url==="https://api.razorpay.com/v1/orders") {
      assert.equal(JSON.parse(init.body).amount,50000);
      return Response.json({id:payment.order_id,amount:50000,currency:"INR"});
    }
    assert.equal(url,"https://api.razorpay.com/v1/payments/pay_sample");
    return Response.json(payment);
  });

  const app = express();
  app.post("/webhook",express.raw({type:"application/json"}),webhook);
  app.use(express.json(),router);
  app.use((err,req,res,next)=>res.status(err.status || 500).json({message:err.message}));
  const server = app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const token = jwt.sign({id:student._id,role:student.role},env.JWT_SECRET);
  const post = (path,body,headers={})=>http("http://127.0.0.1:"+server.address().port+path,{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token,...headers},body:JSON.stringify(body)});
  const sign = (body,key)=>createHmac("sha256",key).update(body).digest("hex");
  const before = await quote(student);
  assert.equal(before.cycle.paidCurrent,false);
  const order = await post("/orders",{amount:"500",from:before.cycle.from,expectedBalance:70000});
  assert.equal(order.status,200);
  assert.equal((await order.json()).orderId,payment.order_id);
  const callback = {razorpay_order_id:payment.order_id,razorpay_payment_id:payment.id,
    razorpay_signature:sign(payment.order_id+"|"+payment.id,env.RAZORPAY_KEY_SECRET)};
  const event = {event:"payment.captured",payload:{payment:{entity:payment}}};
  const delivery = () => post("/webhook",event,{"x-razorpay-signature":sign(JSON.stringify(event),env.RAZORPAY_WEBHOOK_SECRET)});
  assert.equal((await post("/webhook",event)).status,400);
  assert.equal((await post("/verify",{...callback,razorpay_signature:"invalid"})).status,400);
  payment.status = "authorized";
  assert.equal((await post("/verify",callback)).status,409);
  assert.equal(receipts.length,0);
  payment.status = "captured";
  assert.equal((await delivery()).status,200);
  assert.equal((await post("/verify",callback)).status,200);
  assert.equal((await delivery()).status,200);
  assert.equal(receipts.length,1);
  const partial = await quote(student);
  assert.equal(partial.cycle.totalDue,20000);
  assert.equal(partial.cycle.paidCurrent,true);
  await recordPayment({id:"s",mode:"Cash",actor:"reception",amount:20000,requestId:"counter",
    from:partial.cycle.from,through:partial.cycle.through,expectedBalance:20000});
  assert.equal((await quote(student)).cycle.totalDue,0);
  assert.equal(receipts.length,2);
});

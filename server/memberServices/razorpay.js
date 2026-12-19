const { createHmac, timingSafeEqual } = require("node:crypto");
const express = require("express");
const auth = require("../middleware/authMiddleware");
const Student = require("../models/Student");
const { PaymentOrder } = require("./models");
const { amountInPaise, allocatePayment } = require("./billing");
const { quote, recordPayment, problem } = require("./payments");

const enabled = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET);
function signed(body, signature, secret) {
  if (!secret || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(body).digest(), Buffer.from(signature,"hex"));
}
async function provider(path, body) {
  const token = Buffer.from(process.env.RAZORPAY_KEY_ID+":"+process.env.RAZORPAY_KEY_SECRET).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/"+path, {
    method:body ? "POST" : "GET", headers:{Authorization:"Basic "+token,"Content-Type":"application/json"},
    body:body && JSON.stringify(body), signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw problem(502,"Razorpay could not confirm this request. Check your receipts before retrying.");
  return response.json();
}
async function settle(order, payment) {
  if (payment.order_id!==order.orderId || payment.amount!==order.amountPaise || payment.currency!=="INR" ||
      payment.status!=="captured" || !/^pay_[A-Za-z0-9]+$/.test(payment.id))
    throw problem(409,"Payment is awaiting capture or verification. Check My receipts before paying again.");
  return recordPayment({id:order.student,amount:order.amountPaise,mode:"Razorpay",requestId:order.orderId,
    order,paymentId:payment.id});
}
const endpoint = fn => async (req,res,next) => {
  try { res.set("Cache-Control","no-store").json(await fn(req)); }
  catch (err) {next(err);}
};
const router = express.Router();
router.use(auth);
router.post("/orders",endpoint(async req=>{
  if (!enabled()) throw problem(503,"Online payment is unavailable. Contact reception.");
  const student = await Student.findOne({_id:req.user.id,role:"student",accountStatus:{$nin:["inactive","blocked"]}});
  if (!student) throw problem(403,"An eligible student account is required.");
  const amount = amountInPaise(req.body.amount);
  if (amount<100) throw problem(400,"Online payments start at ₹1.");
  const {cycle,outstanding} = await quote(student);
  if (cycle.from!==req.body.from || cycle.maxPayment!==req.body.expectedBalance)
    throw problem(409,"Fee details changed. Refresh and check your fee periods.");
  const allocations = allocatePayment(outstanding,amount);
  const order = await provider("orders",{amount,currency:"INR"});
  if (!/^order_[A-Za-z0-9]+$/.test(order.id) || order.amount!==amount || order.currency!=="INR")
    throw problem(502,"Unable to prepare checkout.");
  await PaymentOrder.create({orderId:order.id,student:student._id,amountPaise:amount,allocations,keyId:process.env.RAZORPAY_KEY_ID});
  return {orderId:order.id,amount,key:process.env.RAZORPAY_KEY_ID};
}));
router.post("/verify",endpoint(async req=>{
  const {razorpay_order_id:id,razorpay_payment_id:paymentId,razorpay_signature:sig} = req.body;
  if (typeof id!=="string" || typeof paymentId!=="string" || !/^pay_[A-Za-z0-9]+$/.test(paymentId))
    throw problem(400,"Invalid payment details.");
  const order = await PaymentOrder.findOne({orderId:id,student:req.user.id}).lean();
  if (!order || !signed(order.orderId+"|"+paymentId,sig,process.env.RAZORPAY_KEY_SECRET))
    throw problem(400,"Payment verification failed.");
  return settle(order,await provider("payments/"+paymentId));
}));
const webhook = endpoint(async req=>{
  if (!Buffer.isBuffer(req.body) || !signed(req.body,req.get("x-razorpay-signature"),process.env.RAZORPAY_WEBHOOK_SECRET))
    throw problem(400,"Invalid webhook signature.");
  const event = JSON.parse(req.body.toString("utf8"));
  if (event.event==="payment.captured") {
    const payment = event.payload?.payment?.entity;
    if (typeof payment?.order_id === "string") {
      const order = await PaymentOrder.findOne({orderId:payment.order_id}).lean();
      if (order) await settle(order,payment);
    }
  }
  return {received:true};
});
module.exports = {router,webhook,enabled};

const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");
const webpush = require("web-push");
const Student = require("../models/Student");
const auth = require("../middleware/authMiddleware");
const { keys, validSubscription } = require("../updates/reminders");
const { Device } = require("../updates/models");
const events = require("./events");
const Phones = mongoose.model("PortalAlertPhone", new mongoose.Schema({ deliveryReady: Boolean, attendanceReminder: String, 
  endpoint:{type:String,unique:true},keys:{auth:String,p256dh:String},
  owner:{type:mongoose.Schema.Types.ObjectId,index:true,required:true},role:String
}));
async function send(phone, vapid, payload, ttl = 3600) {
  try {
    await webpush.sendNotification({endpoint:phone.endpoint,keys:phone.keys},JSON.stringify(payload),{
      TTL:ttl,urgency:"high",timeout:8000,
      vapidDetails:{subject:"https://newdrishtilibrary.live",publicKey:vapid.publicKey,privateKey:vapid.privateKey}
    });
  } catch(e) {
    if([404,410].includes(e.statusCode)) await Phones.deleteOne({_id:phone._id,owner:phone.owner,endpoint:phone.endpoint});
    throw e;
  }
}
const router=express.Router();
router.use(auth);
router.get("/key", async(req,res,next)=>{
  try {res.json({publicKey:(await keys()).publicKey});} catch(e){next(e);}
});
router.post("/status",async(req,res,next)=>{
  try {
    const endpoint=String(req.body.endpoint);
    const phone=await Phones.exists({ deliveryReady: {$ne:false}, owner:req.user.id,role:req.user.role,endpoint});
    const enabled=Boolean(phone && (req.user.role!=="student" || await Device.exists({student:req.user.id,endpoint})));
    res.json({enabled});
  }catch(e){next(e);}
});
router.post("/enable",async(req,res,next)=>{
  try {
    const sub=req.body;
    if(!validSubscription(sub)) return res.status(400).json({message:"Unsupported push subscription."});
    const phone=await Phones.findOneAndUpdate({endpoint:sub.endpoint},{$set:{ deliveryReady: false, 
      owner:req.user.id,role:req.user.role,keys:{auth:sub.keys.auth,p256dh:sub.keys.p256dh}
    }},{upsert:true,new:true});
    // Existing admin devices reuse their worker. Remove the former seat-only registration.
    if(req.user.role==="admin") await Device.deleteOne({endpoint:sub.endpoint});
    if(req.user.role==="student") await Device.deleteOne({endpoint:sub.endpoint,student:{$ne:req.user.id}});
    if(req.user.role==="student") await Device.updateOne({endpoint:sub.endpoint},{$set:{student:req.user.id,keys:phone.keys}},{upsert:true});
    await send(phone,await keys(),{text:"Your phone alerts are enabled.",tag:"portal-test",url:req.user.role==="admin"?"/admin/dashboard":"/dashboard/updates"});
await Phones.updateOne({_id:phone._id,owner:req.user.id},{$set:{deliveryReady:true}});

    res.json({success:true});
  }catch(e){next(e);}
});
router.delete("/",async(req,res,next)=>{
  try{await Phones.deleteOne({endpoint:String(req.body.endpoint),owner:req.user.id});await Device.deleteOne({endpoint:String(req.body.endpoint),student:req.user.id});res.sendStatus(204);}catch(e){next(e);}
});
async function dispatch(key,req,data,status) {
  const event=await events(key,req,data,status);
  if(!event) return;
  const filter={role:event.role,deliveryReady:{$ne:false}};
  if(event.role==="student" && !event.broadcast && !event.owner) return;
  if(event.owner) filter.owner=event.owner;
  const phones=await Phones.find(filter).lean();
  if(!phones.length) return;
  const accounts={_id:{$in:phones.map(p=>p.owner)},role:event.role,accountStatus:{$nin:["blocked","inactive"]}};
  if(event.shift) accounts.preferredShift=event.shift;
  const live=new Set((await Student.find(accounts).distinct("_id")).map(String));
  const eligible=phones.filter(p=>live.has(String(p.owner)));
  if(!eligible.length) return;
  const vapid=await keys();
  const payload={text:event.text.slice(0,240),url:event.url,tag:crypto.createHash("sha256").update([key,data?._id||data?.request?._id||req.params.id||"",event.text,req.body?.requestId||""].join("|")).digest("hex").slice(0,32)};
  for(let i=0;i<eligible.length;i+=8) {
    const results=await Promise.allSettled(eligible.slice(i,i+8).map(p=>send(p,vapid,payload)));
    if(results.some(r=>r.status==="rejected")) console.warn("A portal push was not delivered");
  }
}
function observe(req,res,next){
  if(!["POST","PATCH","PUT","DELETE"].includes(req.method)) return next();
  const json=res.json, sendStatus=res.sendStatus;
  let queued=false;
  function queue(data) {
    if(queued || !req.route || res.statusCode<200 || res.statusCode>=300) return;
    queued=true;
    const route=Array.isArray(req.route.path)?req.path:req.route.path;
    const key=req.method+" "+req.baseUrl.replace(/^\/api/,"")+route;
    // Capture verified identity and route parameters before Express unwinds the router.
    const ctx={params:{...req.params},user:req.user,body:req.body};
    void dispatch(key,ctx,data,res.statusCode).catch(()=>console.warn("Portal notification failed"));
  }
  res.json=function(data){queue(data);return json.call(this,data);};
  res.sendStatus=function(code){this.statusCode=code;queue({});return sendStatus.call(this,code);};
  next();
}
module.exports={router,observe,Phones,send};


const test = require("node:test");
const assert = require("node:assert/strict");
const {once} = require("node:events");
const express = require("express");
const mongoose = require("mongoose");
const Student = require("../models/Student");
const {Receipt,FeeCharge} = require("./models");
const {quote} = require("./payments");
const {dateAt} = require("../attendance/calendar");
const adminOnly = require("../middleware/adminMiddleware");
const events = require("../notifications/events");
const upi = require("./upi");

const payload = "upi://pay?pa=demo%40example&pn=Library%20Test&cu=INR";
const sample = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHsAAAB7CAYAAABUx/9/AAAAAklEQVR4AewaftIAAAUiSURBVO3BQY4kNxIAQXei/v9l377EjUAie0rSLEgz+8F1hMV1jMV1jMV1jMV1jMV1jMV1jMV1jMV1jMV1jMV1jMV1jA8vqXxbxVAZFUNlVAyVUTFU3qj4LZVRsaPybRVvLK5jLK5jfPgDFb+lslMxVJ5U7FQ8UdlRGRU7KqPijYrfUvmtxXWMxXWMD1+i8qTityp2VHYqhspOxU7FUHmislPxROVJxTcsrmMsrmN8+Muo7KiMilGxo7JTMVR2KkbFjsqoGCp/q8V1jMV1jA9/sYpvqHhDZadiVAyVUfG3WlzHWFzH+PAlFd+mslPxpGJHZVQMlTdURsVvVfxbFtcxFtcxPvwBlX9SxVDZURkVQ2VUvFExVN5QGRU7Kv+FxXWMxXUM+8FfRGVU7KiMiicqTyqGyqgYKjsV/w8W1zEW1zE+vKQyKp6ojIqh8kRlp2KojIqhMiqGyhsqv6XyWxU7KqPijcV1jMV1DPvBL6mMiqGyU/ENKk8qhspOxVAZFW+oPKkYKqNiR2Wn4rcW1zEW1zE+vKQyKobKqNhR2akYKr9V8YbKqPgvqOxUDJVvWFzHWFzH+PBSxU7FUBkVOxVD5UnFUBkVOyqjYkdlqIyKHZUnFUPljYp/0uI6xuI6xoc/oDIqdlRGxVDZqRgqQ2VH5bcqhspQGRVPKp6ojIqh8m9ZXMdYXMewH7yg8kbFE5UnFUPlScWOyqjYURkVT1RGxTeojIpvWFzHWFzHsB/8g1SeVDxRGRVDZVQMlVExVHYqnqiMiqGyU/FE5Y2K31pcx1hcx/jwB1R2KnYqdlRGxVAZFTsVQ2VU7FQMlaHybSqjYqiMiicq37C4jrG4jmE/eEHljYodlZ2KobJTMVRGxVDZqRgqo+KJyk7FUBkVQ+WNih2VUfHG4jrG4jrGh5cqhsqo2FHZqdhR2akYKqPiG1RGxVAZFTsqo2KnYqiMiicqo+K3FtcxFtcx7AdfoLJTMVSeVAyV36oYKqNiR2VUPFHZqfg2lVHxW4vrGIvrGPaDL1MZFd+gMiqGyhsVb6jsVAyVUbGjMip2VEbFty2uYyyuY3z4AypvqOxUDJVRMSqeVAyVUTFURsWOyhOVUTFUnqj8FxbXMRbXMT68pDIqdlSeVAyVUTFUnlS8UTFUnlQMlR2VUfFEZVTsqIyKb1hcx1hcx/jwUsWTiqGyo/JGxVAZKk9URsWTiqGyUzFUnqg8UdlRGRW/tbiOsbiOYT/4ApVR8YbKk4onKqNiqLxRsaMyKobKk4qhslPxT1pcx1hcx7AfvKDyWxVD5UnFUHlS8YbKqHiislMxVH6r4onKqHhjcR1jcR3jw0sV31CxozJUdireUNmpeKIyKnZUdiqeqDxR+YbFdYzFdYwPL6l8W8WTiqGyUzFUnqiMiicqo2JUDJUdlVGxo/Kk4rcW1zEW1zE+/IGK31LZqRgqQ2Wn4o2KoTJURsW3VbxRMVS+YXEdY3Ed48OXqDypeKIyKobKjsqoGBVDZadiqAyVb1B5o2Kn4hsW1zEW1zE+/GUqdiqGyhOVUTFURsWoGCqjYqgMlZ2KobJTMVR2VEbFNyyuYyyuY3z4i6mMilGxo/KGyqgYFUNlVDxReaLypOLbFtcxFtcxPnxJxbdVPFEZFU8qhsobKqNip+JvtbiOsbiO8eEPqHybyqjYUXlDZVR8m8q3VeyojIo3FtcxFtcx7AfXERbXMRbXMRbXMRbXMRbXMRbXMRbXMRbXMRbXMRbXMRbXMf4Hjh3uF1hzdSgAAAAASUVORK5CYII=";

test("reads the uploaded QR, preserving its image and its bank payment link",()=>{
  const {info,png} = upi.readImage(sample);
  assert.equal(info.vpa,"demo@example");
  assert.equal(info.payload,payload);
  assert.equal(info.name,"Library Test");
  assert.equal(sample,"data:image/png;base64,"+png.toString("base64"));
});
test("rejects unreadable, non-UPI and fixed-amount QR input",()=>{
  assert.throws(()=>upi.readImage("data:image/png;base64,YWJj"));
  for (const invalid of ["https://example.org",payload+"&am=800",payload+"&pa=another@bank"]) {
    assert.throws(()=>upi.recipient(invalid));
  }
});

test("UPI reporting alerts the admin and creates a receipt only on verified approval",async t=>{
  const s = {_id:"student",studentId:"LIBTEST",fullName:"Ratnesh",role:"student",joiningDate:dateAt(Date.now()),monthlyFeePaise:70000};
  const receipts = [],charges = [],claims = [],images = [];
  let settings;
  const same = (doc,filter)=>doc && Object.entries(filter).every(([k,v])=>v?.$in ? v.$in.includes(doc[k]) : doc[k]===v);
  const query = result=>({
    then(resolve,reject){return Promise.resolve(result).then(resolve,reject);},
    select(){return this;},session(){return this;},lean:async()=>result
  });
  t.mock.method(mongoose.connection,"transaction",async fn=>fn({}));
  t.mock.method(Student,"findOneAndUpdate",()=>query(s));
  t.mock.method(upi.Settings,"findById",()=>query(settings));
  t.mock.method(upi.Settings,"updateOne",async (filter,update)=>{settings=update.$set;});
  const QrImage = mongoose.model("LibraryUpiImage");
  t.mock.method(QrImage,"create",async ([row])=>{
    const image={...row,_id:"image"+images.length};
    images.push(image);
    return [image];
  });
  t.mock.method(QrImage,"findById",id=>query(images.find(d=>d._id===id)));
  t.mock.method(upi.Claim,"findOne",filter=>query(claims.find(c=>same(c,filter))));
  t.mock.method(upi.Claim,"findById",id=>query(claims.find(c=>c._id===id)));
  t.mock.method(upi.Claim,"create",async ([row])=>{
    const id="c"+claims.length;
    const doc={...row,id,_id:id,save:async()=>{}};
    claims.push(doc);return [doc];
  });
  t.mock.method(upi.Claim,"findOneAndUpdate",(filter,update)=>{
    const doc=claims.find(c=>same(c,filter));
    if(doc && claims.some(c=>c.reservedReference===update.$set.reservedReference)) throw Object.assign(Error(),{code:11000});
    if(doc) Object.assign(doc,update.$set);
    return query(doc);
  });
  t.mock.method(Receipt,"find",()=>query(receipts));
  t.mock.method(Receipt,"findOne",filter=>query(receipts.find(r=>same(r,filter))));
  t.mock.method(Receipt,"create",async ([row])=>{
    const receipt={...row,_id:"r"+receipts.length};receipts.push(receipt);return [receipt];
  });
  t.mock.method(FeeCharge,"find",()=>query(charges));
  t.mock.method(FeeCharge,"updateOne",async(filter,update)=>{
    if(!charges.some(c=>same(c,filter))) charges.push({...filter,...update.$setOnInsert});
  });

  const app = express(), router=express.Router();
  app.use(express.json(),(req,res,next)=>{
    req.user={role:req.get("test-role") || "student",id:req.get("test-owner") || "student"};next();
  });
  upi.mount(router,adminOnly,fn=>async(req,res,next)=>{try{res.json(await fn(req));}catch(e){next(e);}});
  app.use(router);
  app.use((e,req,res,next)=>res.status(e.status || 500).json({message:e.message}));
  const server = app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const request=(method,path,body,role="student",owner=role)=>fetch("http://127.0.0.1:"+server.address().port+"/upi/"+path,{
    method,headers:{"Content-Type":"application/json","test-owner":owner,"test-role":role},body:body && JSON.stringify(body)});

  assert.equal((await request("PUT","settings",{image:sample})).status,403);
  assert.equal((await request("GET","settings/qr-image")).status,403);
  assert.equal((await request("GET","settings/qr-image",null,"admin")).status,404);
  const preview = await request("POST","preview",{image:sample},"admin");
  assert.equal((await preview.json()).vpa,"demo@example");
  const saved=await request("PUT","settings",{image:sample,expectedVpa:"demo@example"},"admin");
  assert.equal(saved.status,200);
  const savedImage = await request("GET","settings/qr-image",null,"admin");
  assert.equal(savedImage.status,200);
  assert.equal("data:image/png;base64,"+Buffer.from(await savedImage.arrayBuffer()).toString("base64"),sample);
  const start = async amount=>{
    const {cycle}=await quote(s);
    const res=await request("POST","start",{amount,from:cycle.from,expectedBalance:cycle.maxPayment});
    assert.equal(res.status,200);
    return res.json();
  };
  const draft=await start(500);
  assert.equal(draft.link,payload);
  assert.equal((await start(500))._id,draft._id);
  const {PNG}=require("pngjs");
  const pixels=PNG.sync.read(Buffer.from(sample.split(",")[1],"base64"));
  const replacement="data:image/png;base64,"+PNG.sync.write(pixels,{deflateLevel:1}).toString("base64");
  assert.notEqual(replacement,sample);
  assert.equal((await request("PUT","settings",{image:replacement,expectedVpa:"demo@example"},"admin")).status,200);
  const current=await request("GET","settings/qr-image",null,"admin");
  assert.equal("data:image/png;base64,"+Buffer.from(await current.arrayBuffer()).toString("base64"),replacement);
  const image=await request("GET",draft._id+"/qr-image");
  assert.match(image.headers.get("content-type"),/image\/png/);
  assert.equal("data:image/png;base64,"+Buffer.from(await image.arrayBuffer()).toString("base64"),sample);
  assert.equal((await request("GET",draft._id+"/qr-image",null,"student","other-student")).status,404);
  const report=(id,reference)=>request("POST",id+"/report",{reference});
  const review=(id,decision,reason)=>request("PATCH",id+"/review",{decision,reason},"admin");
  const ref="123456789012";
  assert.equal((await report(draft._id,"123")).status,400);
  const response=await (await report(draft._id,ref)).json();
  const alert=await events("POST /member-services/upi/:id/report",{params:{},user:s},response,200);
  assert.equal(alert.role,"admin");
  assert.equal(alert.url,"/admin/dashboard?panel=fees");
  assert.match(alert.text,/Ratnesh.*₹500.*verification/);
  assert.ok(!alert.text.includes(ref));
  const replay=await (await report(draft._id,ref)).json();
  assert.equal(await events("POST /member-services/upi/:id/report",{params:{}},replay,200),undefined);
  assert.equal(receipts.length,0);
  assert.equal((await quote(s)).cycle.paidCurrent,false);
  assert.equal((await request("PATCH",draft._id+"/review",{decision:"Confirmed"})).status,403);
  const confirmed=await (await review(draft._id,"Confirmed")).json();
  const studentAlert=await events("PATCH /member-services/upi/:id/review",{params:{}},confirmed,200);
  assert.equal(studentAlert.owner,"student");
  assert.equal((await (await review(draft._id,"Confirmed")).json()).changed,false);
  assert.equal(receipts.length,1);
  assert.equal(receipts[0].upiReference,ref);
  assert.equal((await quote(s)).cycle.totalDue,20000);
  assert.equal((await quote(s)).cycle.paidCurrent,true);

  const second=await start(200);
  assert.equal((await report(second._id,ref)).status,409);
  assert.equal((await report(second._id,"234567890123")).status,200);
  assert.equal((await review(second._id,"Rejected","Credit not found")).status,200);
  assert.equal(claims[1].reservedReference,undefined);
  assert.equal((await review(second._id,"Confirmed")).status,409);
  assert.equal(receipts.length,1);
  const third=await start(200);
  await report(third._id,"234567890123");
  receipts.push({_id:"manual",student:"student",amountPaise:20000,upiReference:"234567890123",mode:"UPI",
    from:s.joiningDate,through:receipts[0].through});
  assert.equal((await review(third._id,"Confirmed")).status,200);
  assert.equal(claims[2].receipt,"manual");
  assert.equal(receipts.length,2);
});

test("saved UTR report goes through the phone-alert middleware to subscribed admins",async t=>{
  const {observe} = require("../notifications/portal");
  const Phones = mongoose.model("PortalAlertPhone");
  const {Settings} = require("../updates/models");
  const webpush = require("web-push");
  const deliveries = [];
  t.mock.method(Phones,"find",filter=>{
    assert.equal(filter.role,"admin");
    assert.deepEqual(filter.deliveryReady,{$ne:false});
    return {lean:async()=>[{owner:"admin1",endpoint:"https://example.invalid/admin",keys:{}}]};
  });
  t.mock.method(Student,"find",filter=>{
    assert.equal(filter.role,"admin");
    return {distinct:async()=>["admin1"]};
  });
  t.mock.method(Settings,"findById",()=>({select:async()=>({publicKey:"test",privateKey:"test"})}));
  t.mock.method(webpush,"sendNotification",async (sub,payload)=>{deliveries.push([sub.endpoint,JSON.parse(payload)]);});
  const app=express(),router=express.Router();
  app.use(express.json());
  app.use("/api",observe);
  router.post("/upi/:id/report",(req,res)=>res.json({_id:req.params.id,name:"Ratnesh",libraryId:"LIBTEST",amountPaise:50000,changed:req.body.changed}));
  app.use("/api/member-services",router);
  const server=app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  for(const changed of [true,false]) {
    const response=await fetch("http://127.0.0.1:"+server.address().port+"/api/member-services/upi/example/report",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({changed})});
    assert.equal(response.status,200);
  }
  assert.equal(deliveries.length,1);
  assert.equal(deliveries[0][0],"https://example.invalid/admin");
  assert.equal(deliveries[0][1].url,"/admin/dashboard?panel=fees");
  assert.match(deliveries[0][1].text,/Ratnesh.*₹500.*verification/);
});

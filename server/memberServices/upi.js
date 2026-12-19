const mongoose = require("mongoose");
const Student = require("../models/Student");
const {Receipt} = require("./models");
const {amountInPaise, allocatePayment} = require("./billing");
const {quote, recordInSession, problem} = require("./payments");
const {Schema} = mongoose;
const {PNG} = require("pngjs");
const jsQR = require("jsqr");
const QrImage = mongoose.model("LibraryUpiImage",new Schema({png:{type:Buffer,required:true}}));

const Settings = mongoose.model("LibraryUpiSettings", new Schema({
  _id:String, vpa:String, name:String, payload:String, imageId:Schema.Types.ObjectId,
  changedBy:{type:Schema.Types.ObjectId, ref:"Student"}
}, {timestamps:true}));
const claimSchema = new Schema({
  student:{type:Schema.Types.ObjectId, ref:"Student", required:true},
  name:String, libraryId:String, amountPaise:Number,
  payee:{vpa:String,name:String,payload:String,imageId:Schema.Types.ObjectId},
  allocations:[new Schema({from:String,through:String,billed:Number,amountPaise:Number},{_id:false})],
  status:{type:String, enum:["Draft","Pending","Confirmed","Rejected","Cancelled"], required:true},
  reference:String, reservedReference:String, submittedAt:Date,
  reviewedBy:{type:Schema.Types.ObjectId,ref:"Student"}, reviewedAt:Date, reason:String,
  receipt:{type:Schema.Types.ObjectId,ref:"FeeReceipt"}
}, {timestamps:true});
claimSchema.index({reservedReference:1},{unique:true,sparse:true});
claimSchema.index({student:1,createdAt:-1});
claimSchema.index({status:1,submittedAt:1});
const Claim = mongoose.model("LibraryUpiClaim",claimSchema);
const openStates = ["Draft","Pending"];
const fields = "_id student name libraryId amountPaise status reference payee.vpa payee.name submittedAt reviewedAt reason receipt";
const validVpa = /^[a-z0-9][a-z0-9._-]{1,120}@[a-z][a-z0-9.-]{1,62}$/i;

function recipient(payload) {
  let uri;
  try {uri = new URL(payload);} catch {throw problem(400,"Choose the library's reusable UPI payment QR.");}
  const params = uri.searchParams;
  if (payload.length > 2048 || !/^upi:\/\/pay\?/i.test(payload) || uri.host !== "pay" ||
      uri.hash || params.getAll("pa").length !== 1 || params.getAll("pn").length > 1 ||
      (params.has("cu") && params.get("cu") !== "INR") ||
      params.getAll("am").some(v => Number(v) !== 0) || (params.has("mam") && Number(params.get("mam")) !== 0))
    throw problem(400,"Choose a reusable INR UPI QR without a fixed amount.");
  const vpa = (params.get("pa") || "").trim();
  const name = (params.get("pn") || "").trim();
  if (!validVpa.test(vpa) || name.length > 120 || /[\x00-\x1f]/.test(name))
    throw problem(400,"This QR does not contain valid UPI recipient details.");
  return {vpa,name:name || vpa,payload};
}
function readImage(encoded) {
  const prefix = "data:image/png;base64,";
  if (typeof encoded !== "string" || !encoded.startsWith(prefix) || encoded.length > 8 * 1024 * 1024)
    throw problem(400,"Choose a clear library QR image up to 5 MB.");
  const png = Buffer.from(encoded.slice(prefix.length),"base64");
  if (png.length < 33 || png.subarray(0,8).toString("hex") !== "89504e470d0a1a0a" ||
      png.toString("ascii",12,16) !== "IHDR" ||
      png.readUInt32BE(16)>1400 || png.readUInt32BE(20)>1400)
    throw problem(400,"Choose a valid QR image.");
  let decoded;
  try { decoded = PNG.sync.read(png); }
  catch { throw problem(400,"Could not read the QR image."); }
  const raw = jsQR(new Uint8ClampedArray(decoded.data),decoded.width,decoded.height)?.data;
  if (!raw) throw problem(400,"Crop the image around the library QR and upload it again.");
  const info = recipient(raw);
  return {png, info};
}
function studentView(row) {
  const view = { _id:row._id, amountPaise:row.amountPaise, status:row.status, reference:row.reference,
    reason:row.reason, receipt:row.receipt, submittedAt:row.submittedAt,
    vpa:row.payee.vpa, payeeName:row.payee.name };
  if (row.status === "Draft") {
    view.link = row.payee.payload;
  }
  return view;
}
async function studentPanel(id) {
  const [settings,open,history] = await Promise.all([
    Settings.exists({_id:"fees"}),
    Claim.findOne({student:id,status:{$in:openStates}}).lean(),
    Claim.find({student:id,status:{$in:["Rejected","Confirmed"]}}).sort({reviewedAt:-1}).limit(5)
      .populate("receipt","voidedAt").lean()
  ]);
  return {enabled:Boolean(settings),active:open && studentView(open),history:history.map(studentView)};
}
async function adminPanel() {
  const [settings,pending] = await Promise.all([
    Settings.findById("fees").select("vpa name imageId").lean(),
    Claim.find({status:"Pending"}).select(fields).sort({submittedAt:1}).limit(50).lean()
  ]);
  return {settings,pending};
}

async function start(req) {
  if (req.user.role !== "student") throw problem(403,"Student account required.");
  const amount = amountInPaise(req.body.amount);
  return mongoose.connection.transaction(async session => {
    const s = await Student.findOneAndUpdate({_id:req.user.id,role:"student",accountStatus:{$nin:["blocked","inactive"]}},
      {$inc:{__v:1}},{session,new:true});
    if (!s) throw problem(403,"Student account unavailable.");
    const active = await Claim.findOne({student:s._id,status:{$in:openStates}}).session(session);
    if (active) return studentView(active);
    const payee = await Settings.findById("fees").session(session).lean();
    if (!payee) throw problem(409,"The library has not configured its UPI QR.");
    const {outstanding,cycle} = await quote(s,session);
    if (req.body.from !== cycle.from || req.body.expectedBalance !== cycle.maxPayment)
      throw problem(409,"Your fees have changed. Refresh before paying.");
    const allocations = allocatePayment(outstanding,amount);
    const [claim] = await Claim.create([{student:s._id,name:s.fullName,libraryId:s.studentId,amountPaise:amount,
      allocations,payee:{name:payee.name,vpa:payee.vpa,payload:payee.payload,imageId:payee.imageId},status:"Draft"}],{session});
    return studentView(claim);
  });
}
async function report(req) {
  const reference = String(req.body.reference || "").trim();
  if (!/^\d{12}$/.test(reference)) throw problem(400,"Enter the 12-digit UPI bank reference (UTR).");
  const filter = {_id:req.params.id,student:req.user.id};
  let claim;
  try {
    claim = await Claim.findOneAndUpdate({...filter,status:"Draft"},{$set:{
      reference,reservedReference:reference,submittedAt:new Date(),status:"Pending"
    }},{new:true}).lean();
  } catch (e) {
    if (e.code === 11000) throw problem(409,"This UTR was already reported. Check your history or contact reception.");
    throw e;
  }
  if (claim) return {_id:claim._id, name:claim.name, libraryId:claim.libraryId,amountPaise:claim.amountPaise,changed:true};
  const prior = await Claim.findOne({...filter,reference,status:{$in:["Pending","Confirmed"]}}).lean();
  if (!prior) throw problem(409,"Payment details changed. Refresh your fee page.");
  return {_id:prior._id,changed:false};
}
async function review(req) {
  const {decision} = req.body;
  const reason = String(req.body.reason || "").trim();
  if (!["Confirmed","Rejected"].includes(decision) || (decision === "Rejected" && (!reason || reason.length>180)))
    throw problem(400,"Choose a decision and give a short reason for rejection.");
  return mongoose.connection.transaction(async session => {
    const claim = await Claim.findById(req.params.id).session(session);
    if (!claim) throw problem(404,"Payment report unavailable.");
    if (claim.status === decision) return {_id:claim._id,changed:false};
    if (claim.status !== "Pending") throw problem(409,"This report is no longer pending.");
    if (decision === "Confirmed") {
      const existing = await Receipt.findOne({upiReference:claim.reference}).session(session);
      if (existing && (existing.voidedAt || String(existing.student)!==String(claim.student) || existing.amountPaise!==claim.amountPaise))
        throw problem(409,"A different or cancelled receipt already has this UTR. Check your bank record.");
      const receipt = existing || await recordInSession({id:claim.student,amount:claim.amountPaise,mode:"UPI",
        requestId:"upi-"+claim.id,actor:req.user.id,claim,upiReference:claim.reference},session);
      claim.receipt = receipt._id;
    } else {
      claim.reason = reason;
      claim.reservedReference = undefined;
    }
    claim.status = decision;
    claim.reviewedBy = req.user.id;
    claim.reviewedAt = new Date();
    await claim.save({session});
    return {_id:claim._id,student:claim.student,amountPaise:claim.amountPaise,status:decision,changed:true};
  });
}
function mount(router,adminOnly,endpoint) {
  router.post("/upi/preview",adminOnly,endpoint(async req=>{
    const {info} = readImage(req.body.image);
    return {vpa:info.vpa,name:info.name};
  }));
  router.put("/upi/settings",adminOnly,endpoint(async req=>{
    const {png,info} = readImage(req.body.image);
    if (req.body.expectedVpa !== info.vpa)
      throw problem(409,"Reopen the QR preview and check the bank recipient.");
    await mongoose.connection.transaction(async session=>{
      const [image] = await QrImage.create([{png}],{session});
      await Settings.updateOne({_id:"fees"},{$set:{...info,imageId:image._id,changedBy:req.user.id}},{upsert:true,session});
    });
    return {vpa:info.vpa,name:info.name};
  }));
  router.get("/upi/settings/qr-image",adminOnly,async (req,res,next)=>{
    try {
      const settings = await Settings.findById("fees").select("imageId").lean();
      const image = settings?.imageId && await QrImage.findById(settings.imageId);
      res.set("Cache-Control","private, no-store");
      if (!image) return res.sendStatus(404);
      return res.type("png").send(image.png);
    } catch (err) { next(err); }
  });
  router.get("/upi/:id/qr-image",async (req,res,next)=>{
    try {
      const claim = await Claim.findOne({_id:req.params.id,student:req.user.id,status:"Draft"}).select("payee.imageId").lean();
      const image = claim && await QrImage.findById(claim.payee.imageId);
      if (!image) return res.sendStatus(404);
      res.set("Cache-Control","private, no-store").type("png").send(image.png);
    } catch (err) {next(err);}
  });
  router.post("/upi/start",endpoint(start));
  router.post("/upi/:id/report",endpoint(report));
  router.delete("/upi/:id",endpoint(async req=>{
    const old = await Claim.updateOne({_id:req.params.id,student:req.user.id,status:"Draft"},{$set:{status:"Cancelled"}});
    if (!old.modifiedCount) throw problem(409,"This payment can no longer be cancelled. Refresh your fee page.");
    return {success:true};
  }));
  router.patch("/upi/:id/review",adminOnly,endpoint(review));
}
module.exports = {mount,adminPanel,studentPanel,recipient,readImage,Claim,Settings};

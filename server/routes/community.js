const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const Student = require("../models/Student");
const { uploadCommunityFile, communityFileUrl, deleteCommunityFile } = require("../utils/r2Storage");

const router = express.Router();
const kinds = ["lost", "doubts", "papers"];
const schema = new mongoose.Schema({
  kind: { type: String, enum: kinds, required: true }, title: String, detail: String,
  author: String, owner: mongoose.Schema.Types.ObjectId, tag: String, place: String, day: String,
  exam: String, year: String, subject: String, shift: String, language: String, link: String, answerKey: String,
  status: String, attachment: String, removing: Boolean, requestId: {type: String, unique: true},
  answers: [{ author: String, text: String }], helpful: mongoose.Schema.Types.ObjectId,
}, { timestamps: true });
schema.index({kind:1, _id:-1});
const Post = mongoose.model("CommunityPost", schema);
const receive = multer({storage: multer.memoryStorage(), limits:{fileSize:10*1024*1024, files:1, fields:16, fieldSize:9000}}).single("attachment");
const validId = value => /^[a-f\d]{24}$/i.test(value);
const fail = (message,status=400) => Object.assign(new Error(message),{status});
const clean = (value, max, required=false) => {
  if (value == null && !required) return "";
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) throw fail("Check the required fields and their length.");
  return value.trim();
};
function link(value) {
  const raw = clean(value, 2000);
  if (!raw) return "";
  let url;
  try { url = new URL(raw); } catch { throw fail("Enter a complete HTTPS link."); }
  if (url.protocol !== "https:" || url.username || url.password) throw fail("Enter a public HTTPS link.");
  return url.href;
}
function fileType(file, kind) {
  const buf = file.buffer;
  if (kind === "papers" && buf.subarray(0,5).toString() === "%PDF-") return "application/pdf";
  if (kind !== "papers") {
    if (buf.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"))) return "image/png";
    if (buf[0]===255 && buf[1]===216 && buf[2]===255) return "image/jpeg";
    if (buf.toString("ascii",0,4)==="RIFF" && buf.toString("ascii",8,12)==="WEBP") return "image/webp";
  }
  throw fail(kind==="papers" ? "Upload a PDF paper." : "Upload a JPG, PNG or WebP photo.");
}
router.param("kind",(req,res,next,value)=> kinds.includes(value)?next():res.sendStatus(404));
router.param("id",(req,res,next,value)=> validId(value)?next():res.sendStatus(404));
const visible = req => ({ _id:req.params.id,kind:req.params.kind,removing:{$ne:true} });
const optionalAuth=(req,res,next)=>req.headers.authorization?auth(req,res,next):next();
router.get("/:kind",optionalAuth,async (req,res)=>{
  const filter = {kind:req.params.kind};
  if(req.user?.role!=="admin" || req.query.manage!=="1") filter.removing={$ne:true};
  if (req.query.before) {
    if (!validId(req.query.before)) throw fail("Invalid page.");
    filter._id={$lt:req.query.before};
  }
  for (const key of ["exam","year","subject","shift","tag"]) {
    if (req.query[key]) filter[key]=clean(req.query[key],100);
  }
  const size = req.query.preview==="1"?3:12;
  const rows = await Post.find(filter).collation({locale:"en",strength:2}).sort({_id:-1}).limit(size+1).select("-__v -requestId -removing").lean();
  const page = rows.slice(0,size).map(({attachment,owner,...row})=>({...row,mine:Boolean(owner && req.user && String(owner)===req.user.id),hasAttachment:Boolean(attachment)}));
  res.set("Cache-Control","no-store").json({items:page,next:rows.length>size?page.at(-1)._id:null});
});
router.get("/:kind/:id/file",async(req,res)=>{
  const row=await Post.findOne(visible(req)).select("attachment").lean();
  if (!row?.attachment) return res.sendStatus(404);
  res.set("Cache-Control","no-store").redirect(await communityFileUrl(row.attachment));
});

async function memberName(req) {
  if(req.user.role!=="student") throw fail("Please use a student account.",403);
  const member=await Student.findById(req.user.id).select("fullName").lean();
  if(!member) throw fail("Please sign in again.",401);
  return member.fullName;
}
router.post("/:kind",optionalAuth,(req,res,next)=>{
  if(req.params.kind==="doubts"&&!req.user) return res.status(401).json({message:"Sign in to ask a question."});
  receive(req,res,err=>err?next(fail("Upload one file up to 10 MB and check the form fields.")):next());
},async(req,res)=>{
  const kind=req.params.kind,b=req.body;
  const post={kind,requestId:clean(b.requestId,40,true),title:clean(b.title,150,true),detail:clean(b.detail,2000),
    author:req.user?await memberName(req):clean(b.name,80,true),owner:req.user?.id};
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(post.requestId)) throw fail("Invalid submission ID.");
  if(kind==="lost"){
    if(!["Lost","Found"].includes(b.tag)) throw fail("Choose Lost or Found.");
    Object.assign(post,{tag:b.tag,place:clean(b.place,100,true),day:clean(b.day,10,true),status:"Open"});
    if(!/^\d{4}-\d{2}-\d{2}$/.test(post.day)||!Number.isFinite(Date.parse(post.day))) throw fail("Choose a valid date.");
  } else if(kind==="doubts"){
    Object.assign(post,{subject:clean(b.subject,100,true),status:"Open"});
  } else {
    for(const key of ["exam","subject","shift","language","year"]) post[key]=clean(b[key],100,["exam","year","subject"].includes(key));
    post.link=link(b.link); post.answerKey=link(b.answerKey);
    if(!/^\d{4}$/.test(post.year)||(!post.link&&!req.file)) throw fail("Add a four-digit year and a paper PDF or source link.");
  }
  const type=req.file && fileType(req.file,kind);
  if(await Post.exists({requestId:post.requestId})) return res.sendStatus(200);
  if(req.file) post.attachment=await uploadCommunityFile(req.file.buffer,type);
  try { await Post.create(post); }
  catch(err){
    if(post.attachment) await deleteCommunityFile(post.attachment);
    if(err.code===11000) return res.sendStatus(200);
    throw err;
  }
  res.sendStatus(201);
});
router.post("/doubts/:id/answers",auth,async(req,res)=>{
  const author=await memberName(req),text=clean(req.body.text,2000,true);
  const result=await Post.updateOne({_id:req.params.id,kind:"doubts",removing:{$ne:true},status:"Open","answers.99":{$exists:false}},{$push:{answers:{author,text}}});
  if(!result.modifiedCount) throw fail("Question closed, removed or answer limit reached.",409);
  res.sendStatus(201);
});
router.patch("/doubts/:id/solved",auth,async(req,res)=>{
  if(!validId(req.body.answer)) throw fail("Select an answer.");
  const row=await Post.findOneAndUpdate({_id:req.params.id,kind:"doubts",owner:req.user.id,"answers._id":req.body.answer,removing:{$ne:true}},{$set:{status:"Solved",helpful:req.body.answer}});
  if(!row) throw fail("Only the question author can select a helpful answer.",403);
  res.sendStatus(204);
});
router.delete("/doubts/:id/answers/:answer",auth,admin,async(req,res)=>{
  if(!validId(req.params.answer)) throw fail("Invalid answer.");
  const filter={_id:req.params.id,kind:"doubts",removing:{$ne:true}};
  const pull={$pull:{answers:{_id:req.params.answer}}};
  await Post.updateOne({...filter,helpful:{$ne:req.params.answer}},pull);
  await Post.updateOne({...filter,helpful:req.params.answer},{...pull,$set:{status:"Open"},$unset:{helpful:1}});
  res.sendStatus(204);
});
router.patch("/lost/:id/returned",auth,async(req,res)=>{
  const result=await Post.updateOne({_id:req.params.id,kind:"lost",owner:req.user.id,removing:{$ne:true}},{$set:{status:"Returned"}});
  if(!result.matchedCount) throw fail("Only the signed-in poster can mark this item returned.",403);
  res.sendStatus(204);
});
router.delete("/:kind/:id",auth,admin,async(req,res)=>{
  const row=await Post.findOneAndUpdate({_id:req.params.id,kind:req.params.kind},{$set:{removing:true}},{new:true});
  if(row?.attachment) await deleteCommunityFile(row.attachment);
  if(row) await Post.deleteOne({_id:row._id});
  res.sendStatus(204);
});
router.use((err,req,res,next)=>{
  if(res.headersSent) return next(err);
  const status=err.status||500;
  if(status===500) console.error("Community request failed",err.name,err.code);
  res.status(status).json({message:status===500?"Unable to complete this request. Please retry.":err.message});
});
module.exports=router;

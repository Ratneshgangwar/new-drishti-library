const mongoose = require("mongoose");
const {randomUUID, randomInt} = require("node:crypto");
const Student = require("../models/Student");
const {getR2SignedUrl, isR2Key} = require("../utils/r2Storage");
const {checkLocation} = require("./location");

const schema = new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId, nonce: String, key: String, direction: String,
  expires: {type: Date, expires: 0}, started: Date
});
const Attempt = mongoose.model("AttendanceFaceAttempt", schema);
const fail = (code, message) => Object.assign(new Error(message), {code});

const Approval = mongoose.model("AttendanceFaceApproval", new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId, key: String, by: mongoose.Schema.Types.ObjectId, at: Date
}));
async function approve(req) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw fail(400, "Invalid student.");
  const student = await Student.findOne({_id:req.params.id, role:"student"}).select("photo");
  if (!isR2Key(student?.photo?.publicId)) throw fail(400, "Upload a profile photo first.");
  if (String(student.photo.publicId) !== req.body.reference) throw fail(409, "Reopen the profile and check the latest photo.");
  await Approval.updateOne({_id:student._id}, {$set:{key:student.photo.publicId, by:req.user.id, at:new Date()}}, {upsert:true});
  return {approved:true};
}
async function approval(req) {
  const student = await Student.findById(req.params.id).select("photo");
  const reference = student?.photo?.publicId;
  return {reference, approved:Boolean(reference && await Approval.exists({_id:req.params.id, key:reference}))};
}
async function start(req) {
  if (!process.env.FACE_VERIFIER_URL || !process.env.FACE_VERIFIER_TOKEN)
    throw fail(503, "Face check-in is awaiting library setup.");
  if (req.body.consent !== true) throw fail(400, "Consent is required for face check-in.");
  checkLocation(req.body.location);
  const student = await Student.findOne({_id:req.user.id, role:"student", seat:{$ne:null}, accountStatus:{$nin:["inactive","blocked"]}}).select("photo");
  if (!student || !isR2Key(student.photo?.publicId)) throw fail(403, "Ask reception to check your seat and profile photo.");
  if (!await Approval.exists({_id:student._id, key:student.photo.publicId})) throw fail(403, "Ask an admin to approve your profile photo for face attendance.");
  const nonce = randomUUID(), direction = randomInt(2) ? "right" : "left";
  const started = new Date();
  try {
    await Attempt.findOneAndUpdate({_id:student._id, $or:[{started:{$lt:new Date(+started-15000)}},{started:null}]},
      {$set:{nonce, direction, key:student.photo.publicId, started, expires:new Date(+started+90000)}}, {upsert:true});
  } catch (error) {
    if (error.code === 11000) throw fail(409, "Please wait 15 seconds before starting another scan.");
    throw error;
  }
  return {nonce, direction};
}

async function verify(req) {
  const location = checkLocation(JSON.parse(req.body.location || "null"));
  if (typeof req.body.nonce !== "string" || !req.files?.first?.length || !req.files?.last?.length)
    throw fail(400, "Start a new face scan.");
  const attempt = await Attempt.findOneAndUpdate({_id:req.user.id, nonce:req.body.nonce, expires:{$gt:new Date()}},
    {$unset:{nonce:1}}, {new:false}).lean();
  if (!attempt) throw fail(409, "Scan expired. Start again.");
  const response = await fetch(await getR2SignedUrl(attempt.key), {signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw fail(503, "Profile photo unavailable. Please retry.");
  const form = new FormData();
  form.set("direction", attempt.direction);
  form.set("reference", await response.blob(), "reference");
  for (const name of ["first","last"]) form.set(name, new Blob([req.files[name][0].buffer]), name + ".jpg");
  const verdict = await fetch(new URL("/verify", process.env.FACE_VERIFIER_URL), {
    method:"POST", headers:{Authorization:"Bearer " + process.env.FACE_VERIFIER_TOKEN}, body:form, signal:AbortSignal.timeout(60000)
  });
  if (!verdict.ok) throw fail(503, "Face verification unavailable. Please retry.");
  if ((await verdict.json()).verified !== true) throw fail(403, "Face check unsuccessful. Try again in good light.");
  return {key:attempt.key, location};
}
module.exports = {start, verify, approval, approve};

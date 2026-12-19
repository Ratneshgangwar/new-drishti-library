const Student = require("../models/Student");
const { uploadToR2, deleteR2Object, getR2SignedUrl, isR2Key } = require("../utils/r2Storage");

const {aadhaarUrl} = require("../utils/aadhaar");

async function replaceAadhaar(req, res) {
  const {side, id} = req.params;
  if (!["front","back"].includes(side) || !/^[a-f\d]{24}$/i.test(id) || !req.file?.size)
    return res.status(400).json({message:"Choose a student, side and non-empty document."});
  try {
    const filter = {_id:id, role:"student"};
    const student = await Student.findOne(filter).select("studentId").lean();
    if (!student) return res.status(404).json({message:"Student not found."});
    const key = await uploadToR2(req.file, student.studentId, "aadhaar");
    // Prepare the preview before replacing the stored side.
    let url;
    try {
      url = await getR2SignedUrl(key);
    } catch (error) {
      await deleteR2Object(key);
      throw error;
    }
    const fields = {"aadhaarDocument.verified":false};
    if (side === "front") {
      fields["aadhaarDocument.publicId"] = key;
      fields["aadhaarDocument.url"] = "";
    } else fields.aadhaarBackKey = key;
    const before = await Student.findOneAndUpdate(filter, {$set:fields})
      .select("aadhaarDocument +aadhaarBackKey").lean();
    if (!before) {
      await deleteR2Object(key);
      return res.status(404).json({message:"Student no longer exists."});
    }
    const old = side === "front" ? before.aadhaarDocument?.publicId : before.aadhaarBackKey;
    const retained = side === "front" ? before.aadhaarBackKey : before.aadhaarDocument?.publicId;
    if (isR2Key(old) && old !== retained) await deleteR2Object(old).catch(() => console.error("Replaced Aadhaar object cleanup failed."));
    res.set("Cache-Control","private, no-store");
    return res.json({success:true, side, url, verified:false});
  } catch {
    return res.status(503).json({message:"Upload could not be confirmed. Reopen the profile before retrying."});
  }
}
async function readAadhaarSide(req,res) {
  const {side,id} = req.params;
  if (!["front","back"].includes(side) || !/^[a-f\d]{24}$/i.test(id))
    return res.status(400).json({message:"Choose a student and document side."});
  res.set("Cache-Control","private, no-store");
  try {
    const student = await Student.findOne({_id:id,role:"student"}).select("aadhaarDocument +aadhaarBackKey").lean();
    const url = student && await aadhaarUrl(student.aadhaarDocument,student.aadhaarBackKey,side);
    if (!url) return res.status(404).json({message:"This document side is unavailable."});
    return res.json({url});
  } catch {
    return res.status(503).json({message:"Unable to open the document. Please retry."});
  }
}
module.exports = {replaceAadhaar,readAadhaarSide};

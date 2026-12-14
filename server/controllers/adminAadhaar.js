const Student = require("../models/Student");
const { uploadToR2, deleteR2Object, isR2Key } = require("../utils/r2Storage");

module.exports = async function replaceAadhaar(req, res) {
  const {side, id} = req.params;
  if (!["front","back"].includes(side) || !/^[a-f\d]{24}$/i.test(id) || !req.file?.size)
    return res.status(400).json({message:"Choose a student, side and non-empty document."});
  try {
    const filter = {_id:id, role:"student"};
    const student = await Student.findOne(filter).select("studentId").lean();
    if (!student) return res.status(404).json({message:"Student not found."});
    const key = await uploadToR2(req.file, student.studentId, "aadhaar");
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
    if (isR2Key(old)) await deleteR2Object(old).catch(() => console.error("Replaced Aadhaar object cleanup failed."));
    return res.json({success:true});
  } catch {
    return res.status(503).json({message:"Upload could not be confirmed. Reopen the profile before retrying."});
  }
};

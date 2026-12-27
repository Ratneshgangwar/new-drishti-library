const Student = require("../models/Student");
const {uploadToR2, getR2SignedUrl, deleteR2Object, isR2Key} = require("../utils/r2Storage");

module.exports = async function replaceStudentPhoto(req, res) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id) || !req.file?.buffer?.length) {
    return res.status(400).json({message: "Choose a student and a photo."});
  }
  const filter = {_id: req.params.id, role: "student"};
  try {
    const student = await Student.findOne(filter).select("studentId").lean();
    if (!student) return res.status(404).json({message: "Student not found."});
    const key = await uploadToR2(req.file, student.studentId, "photo");
    let url;
    try {
      url = await getR2SignedUrl(key);
    } catch (error) {
      await deleteR2Object(key);
      throw error;
    }
    const previous = await Student.findOneAndUpdate(filter, {$set: {photo: {publicId: key, url: ""}}},
      {new: false, runValidators: true}).select("photo").lean();
    if (!previous) {
      await deleteR2Object(key);
      return res.status(404).json({message: "Student not found."});
    }
    const oldKey = previous.photo?.publicId;
    if (isR2Key(oldKey) && oldKey !== key) await deleteR2Object(oldKey).catch(() => console.error("Old student photo cleanup failed."));
    res.set("Cache-Control", "private, no-store");
    return res.json({photo: {url, uploaded: true}});
  } catch {
    return res.status(503).json({message: "Unable to confirm the upload. Reopen the profile to check."});
  }
};

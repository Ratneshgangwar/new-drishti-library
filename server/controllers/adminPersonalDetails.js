const mongoose = require("mongoose");
const Student = require("../models/Student");

const editable = new Set(["fullName", "mobile", "email", "parentMobile", "fatherName", "motherName", "course", "address"]);

module.exports = async function updatePersonalDetails(req, res) {
  const fields = Object.entries(req.body || {});
  if (!mongoose.isValidObjectId(req.params.id) || !fields.length ||
      fields.some(([key, value]) => !editable.has(key) || typeof value !== "string" || !value.trim())) {
    return res.status(400).json({message: "Enter valid personal details."});
  }
  const changes = Object.fromEntries(fields.map(([key, value]) => [key, value.trim()]));
  if (changes.email) {
    changes.email = changes.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes.email)) return res.status(400).json({message: "Enter a valid email address."});
  }
  for (const phone of [changes.mobile, changes.parentMobile]) {
    if (phone && !/^\d{10}$/.test(phone)) return res.status(400).json({message: "Enter a 10-digit mobile number."});
  }
  const filter = {_id: req.params.id, role: "student"};
  try {
    if (changes.mobile || changes.parentMobile) {
      const current = await Student.findOne(filter).select("mobile parentMobile").lean();
      if (!current) return res.status(404).json({message: "Student not found."});
      if ((changes.mobile || current.mobile) === (changes.parentMobile || current.parentMobile)) {
        return res.status(400).json({message: "Student and guardian must have different mobile numbers."});
      }
      filter.mobile = current.mobile;
      filter.parentMobile = current.parentMobile ?? null;
    }
    const updated = await Student.updateOne(filter, {$set: changes}, {runValidators: true});
    if (!updated.matchedCount) return res.status(409).json({message: "Reopen this profile and try again."});
    return res.json({details: changes});
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({message: "This email or mobile number already belongs to an account."});
    return res.status(500).json({message: "Unable to save personal details."});
  }
};

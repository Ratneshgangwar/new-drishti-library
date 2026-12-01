const { Queue } = require("./models");
async function lineup(session, filter = {}) {
  const entries = await Queue.find(filter)
    .sort({ createdAt: 1, _id: 1 })
    .session(session || null)
    .populate("student", "studentId fullName seat preferredShift accountStatus")
    .lean();
  return entries.filter(
    ({ student: s, shift }) =>
      s &&
      !s.seat &&
      !["blocked", "inactive"].includes(s.accountStatus) &&
      (!s.preferredShift || s.preferredShift === shift),
  );
}
module.exports = lineup;

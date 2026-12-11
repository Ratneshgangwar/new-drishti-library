const Student = require("../models/Student");
const { Receipt } = require("./models");
const { monthDays } = require("../attendance/calendar");

module.exports = async function monthlyFees(req) {
  const month = req.query.month;
  const days = monthDays(month);
  if (!days.length) throw Object.assign(new Error("Select a valid report month."), {status:400});
  const start = new Date(days[0] + "T00:00:00+05:30");
  const end = new Date(start.getTime() + days.length * 86400000);
  const [receipts, students] = await Promise.all([
    Receipt.find({createdAt:{$gte:start,$lt:end}})
      .select("student libraryId name amountPaise mode from through createdAt voidedAt voidReason receivedBy")
      .populate("receivedBy","fullName").sort({createdAt:1,_id:1}).lean(),
    Student.find({role:"student",createdAt:{$lt:end}}).select("fullName studentId").lean()
  ]);
  return {month, students, receipts};
};

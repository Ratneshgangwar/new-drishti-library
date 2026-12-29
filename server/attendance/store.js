const mongoose = require("mongoose");
const Seat = require("../models/Seat");
const Student = require("../models/Student");
const { Schema } = mongoose;
const shifts = Seat.studyShifts.shifts;
const periodSchema = new Schema({
  student: { type: Schema.Types.ObjectId, required: true },
  shift: { type: String, enum: shifts, required: true },
  start: { type: Date, required: true },
  end: { type: Date, default: null },
});
periodSchema.index(
  { student: 1 },
  { unique: true, partialFilterExpression: { end: null } },
);
const Period = mongoose.model("AttendancePeriod", periodSchema);
const markSchema = new Schema({
  student: { type: Schema.Types.ObjectId, required: true },
  day: { type: String, required: true },
  shift: { type: String, enum: shifts, required: true },
  at: { type: Date, required: true },
  manualBy: Schema.Types.ObjectId,
  method: {type: String, enum: ["QR", "Location", "Face", "Staff"]},
  location: {type: new Schema({latitude: Number, longitude: Number, accuracy: Number, distance: Number}, {_id: false})},
});
markSchema.index({ student: 1, day: 1 }, { unique: true });
const Mark = mongoose.model("AttendanceMark", markSchema);
const Gate = mongoose.model(
  "AttendanceGate",
  new Schema({
    _id: String,
    token: String,
    expires: Date,
  }),
);
const Closure = mongoose.model(
  "AttendanceClosure",
  new Schema({ _id: String, by: Schema.Types.ObjectId }),
);

async function setShift(student, shift, session) {
  const current = await Period.findOne({ student, end: null }).session(session);
  if (current?.shift === shift || (!current && !shift)) return;
  const now = new Date();
  if (current) {
    current.end = now;
    await current.save({ session });
  }
  if (shift) await Period.create([{ student, shift, start: now }], { session });
}

// Existing assignments start accruing attendance at rollout. Earlier days are unknown.
async function initialize() {
  await Promise.all([Period.init(), Mark.init(), Gate.init(), Closure.init()]);
  if (await Gate.exists({ _id: "allocation-period-sync-v1" })) return;
  try {
    await mongoose.connection.transaction(async (session) => {
      if (await Gate.exists({ _id: "allocation-period-sync-v1" }).session(session)) return;
      await Gate.create([{ _id: "allocation-period-sync-v1" }], { session });
      await Gate.updateOne({ _id: "reception" }, { $setOnInsert: { _id: "reception" } }, { upsert: true, session });
      await Gate.updateOne({ _id: "initialized" }, { $setOnInsert: { _id: "initialized" } }, { upsert: true, session });
      const roster = await Student.find({
        role: "student",
        seat: { $ne: null },
        accountStatus: { $nin: ["blocked", "inactive"] },
      })
        .select("seat preferredShift")
        .session(session)
        .lean();
      const seats = await Seat.find({ _id: { $in: roster.map((s) => s.seat) } })
        .select("student allocations")
        .session(session)
        .lean();
      const byId = new Map(seats.map((s) => [String(s._id), s]));
      const expected = new Map();
      for (const s of roster) {
        const seat = byId.get(String(s.seat));
        const shift =
          seat?.allocations?.find((a) => s._id.equals(a.student))?.shift ||
          (s._id.equals(seat?.student) && s.preferredShift);
        if (shifts.includes(shift)) expected.set(String(s._id), shift);
      }
      const open = await Period.find({ end: null }).session(session);
      const now = new Date();
      const closeIds = [];
      for (const period of open) {
        const id = String(period.student);
        if (expected.get(id) === period.shift) expected.delete(id);
        else closeIds.push(period._id);
      }
      if (closeIds.length) {
        await Period.updateMany({ _id: { $in: closeIds } }, { $set: { end: now } }, { session });
      }
      const missing = Array.from(expected, ([student, shift]) => ({ student, shift, start: now }));
      if (missing.length) await Period.insertMany(missing, { session });
    });
  } catch (e) {
    if (e.code !== 11000 || !(await Gate.exists({ _id: "allocation-period-sync-v1" })))
      throw e;
  }
}
module.exports = { Period, Mark, Gate, Closure, setShift, initialize, shifts };

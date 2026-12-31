const express = require("express");
const mongoose = require("mongoose");
const { randomBytes } = require("crypto");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const Student = require("../models/Student");
const { Period, Mark, Gate, Closure, shifts } = require("./store");
const { dateAt, bounds, shiftDay, monthDays, daily } = require("./calendar");
const { Leave } = require("../memberServices/models");
const {checkLocation} = require("./location");
const router = express.Router();
const problem = (code, message) => Object.assign(new Error(message), { code });
const handle = (fn) => async (req, res) => {
  try {
    res.set("Cache-Control", "no-store").json(await fn(req));
  } catch (e) {
    const code = [400, 403, 404, 409, 503].includes(e.code) ? e.code : 500;
    if (code === 500) console.error("Attendance:", e.message);
    res.status(code).json({
      message:
        code === 500 ? "Attendance unavailable. Please retry." : e.message,
    });
  }
};
router.use(auth);
function newGate(now) {
  const day = dateAt(now, 8);
  const nextMorning = Date.parse(day + "T08:00:00+05:30") + 86400000;
  return {
    token: randomBytes(24).toString("hex"),
    expires: new Date(Math.min(+now + 60000, nextMorning)),
  };
}
router.get(
  "/reception",
  admin,
  handle(async () => {
    const now = new Date();
    await Gate.updateOne(
      {
        _id: "reception",
        $or: [{ expires: null }, { expires: { $lte: now } }],
      },
      { $set: newGate(now) },
    );
    return Gate.findById("reception").select("token expires -_id").lean();
  }),
);

async function report(month, studentId) {
  const days = monthDays(month);
  if (!days.length) throw problem(400, "Choose a valid month.");
  const from = new Date(bounds(days[0], "24 Hours")[0]);
  const until = new Date(bounds(days.at(-1), "8 PM – 8 AM")[1]);
  const filter = studentId ? { student: studentId } : {};
  const [periods, marks, closures, leaves] = await Promise.all([
    Period.find({
      ...filter,
      start: { $lt: until },
      $or: [{ end: null }, { end: { $gt: from } }],
    })
      .sort({ start: -1 })
      .lean(),
    Mark.find({ ...filter, day: { $gte: days[0], $lte: days.at(-1) } }).lean(),
    Closure.find({ _id: { $in: days } }).lean(),
    Leave.find({...filter, day: {$in:days}, status:"Approved"}).select("student day shift").lean(),
  ]);
  const ids = [
    ...new Set([...periods, ...marks].map((p) => String(p.student))),
  ];
  const people = await Student.find({ _id: { $in: ids } })
    .select("studentId fullName")
    .sort({ studentId: 1 })
    .lean();
  const closed = new Set(closures.map((c) => c._id));
  const approved = new Map(leaves.map(l => [l.student + "/" + l.day, l.shift]));
  const keyed = new Map(marks.map((m) => [m.student + "/" + m.day, m]));
  const now = Date.now();
  return {
    days,
    shifts,
    today: dateAt(now),
    closed: [...closed],
    rows: people.map((s) => {
      const eligible = periods.filter((p) => s._id.equals(p.student));
      return {
        id: s._id,
        name: s.fullName,
        studentId: s.studentId,
        cells: days.map(day => {
          const key = s._id + "/" + day;
          const cell = daily(day, eligible, keyed.get(key), closed.has(day), now);
          if (cell && !["Present","Closed"].includes(cell.status) && approved.get(key) === cell.shift)
            return {shift:cell.shift, status:"Leave"};
          const mark = keyed.get(key);
          if (mark && cell?.status === "Present") return {...cell, method: mark.method || (mark.manualBy ? "Staff" : "QR"), location: mark.location || null};
          return cell;
        }),
      };
    }),
  };
}
router.get(
  "/mine",
  handle((req) => report(req.query.month, req.user.id)),
);
router.get(
  "/report",
  admin,
  handle((req) => report(req.query.month)),
);
function validDay(day) {
  return (
    typeof day === "string" &&
    day.length === 10 &&
    monthDays(day.slice(0, 7)).includes(day)
  );
}
router.put(
  "/closure",
  admin,
  handle(async (req) => {
    const { day, closed } = req.body;
    if (!validDay(day) || typeof closed !== "boolean")
      throw problem(400, "Invalid closure.");
    if (closed)
      await Closure.updateOne(
        { _id: day },
        { $set: { by: req.user.id } },
        { upsert: true },
      );
    else await Closure.deleteOne({ _id: day });
    return { success: true };
  }),
);
async function mark(req, method, existingSession) {
  const manual = method === "Staff";
  const id = manual ? req.body.student : req.user.id;
  if (!mongoose.isObjectIdOrHexString(id))
    throw problem(400, "Invalid student.");
  if (manual && !validDay(req.body.day)) throw problem(400, "Invalid date.");
  const write = async (session) => {
    const now = new Date();
    const student = await Student.findById(id)
      .select("role seat accountStatus")
      .session(session);
    if (!student || student.role !== "student")
      throw problem(404, "Student not found.");
    const periods = await Period.find({ student: id })
      .sort({ start: -1 })
      .session(session)
      .lean();
    const current = periods.find((p) => !p.end);
    if (
      !manual &&
      (!student.seat ||
        !current ||
        ["inactive", "blocked"].includes(student.accountStatus))
    )
      throw problem(403, "An allocated seat and study timing are required.");
    const day = manual ? req.body.day : shiftDay(now, current.shift);
    const existing = await Mark.findOne({ student: id, day }).session(session);
    if (existing)
      return { day, shift: existing.shift, at: existing.at, already: true };
    const cell = daily(day, periods, null, false, +now);
    if (!cell || (await Closure.exists({ _id: day }).session(session)))
      throw problem(409, "No attendance scheduled for this day.");
    if (manual && (req.body.shift !== cell.shift || cell.status === "Upcoming"))
      throw problem(409, "Choose a started shift for this student.");
    if (!manual) {
      const [start, end] = bounds(day, current.shift);
      if (+now < start || +now >= end || cell.shift !== current.shift)
        throw problem(409, "Check in during your assigned shift.");
    }
    if (method === "QR") {
      const token = req.body.token;
      if (typeof token !== "string" || !/^[a-f0-9]{48}$/.test(token))
        throw problem(400, "Scan the reception QR.");
      const used = await Gate.updateOne(
        { _id: "reception", token, expires: { $gt: now } },
        { $set: newGate(now) },
        { session },
      );
      if (!used.modifiedCount)
        throw problem(409, "QR used or expired. Scan the new reception QR.");
    }
    await Mark.create(
      [
        {
          student: id,
          day,
          shift: cell.shift,
          at: now,
          method,
          location: method === "Location" ? checkLocation(req.body?.location, +now) : undefined,
          manualBy: manual ? req.user.id : undefined,
        },
      ],
      { session },
    );
    return { day, shift: cell.shift, at: now };
  };
  return existingSession ? write(existingSession) : mongoose.connection.transaction(write);
}
router.post(
  "/check-in",
  handle((req) => mark(req, "QR")),
);
router.post(
  "/manual",
  admin,
  handle((req) => mark(req, "Staff")),
);
router.post("/location", handle(req => mark(req, "Location")));
const {today, Help, requestHelp} = require("./today");
router.get("/today", handle(req => today(req.user.id)));
router.post("/help", handle(requestHelp));
router.get("/help", admin, handle(() => Help.find({resolved:false}).sort({createdAt:1}).lean()));
router.post("/help/resolve", admin, handle(async req => {
  if (typeof req.body.id !== "string" || typeof req.body.present !== "boolean")
    throw problem(400, "Choose a request and an action.");
  return mongoose.connection.transaction(async session => {
    const item = await Help.findOneAndUpdate({_id:req.body.id,resolved:false},{$set:{resolved:true}},{session}).lean();
    if (!item) throw problem(409, "This request is already closed or unavailable.");
    if (req.body.present) await mark({user:req.user, body:{student:item.student,day:item.day,shift:item.shift}}, "Staff", session);
    return {success:true};
  });
}));
module.exports = router;



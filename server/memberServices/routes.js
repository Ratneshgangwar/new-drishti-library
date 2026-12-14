const express = require("express");
const mongoose = require("mongoose");
const auth = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminMiddleware");
const Student = require("../models/Student");
const Seat = require("../models/Seat");
const { Mark, Period } = require("../attendance/store");
const { dateAt, monthDays, bounds } = require("../attendance/calendar");
const {monthlyCycle} = require("./monthlyCycle");
const { coverage, summarize } = require("./ledger");
const { FeeCharge, Receipt, Queue, Leave, Issue } = require("./models");
const { allocate } = require("../controllers/seatController");
const { shifts, available, problem } = Seat.studyShifts;
const router = express.Router();
router.use(auth);
router.get("/admin/monthly-fees", adminOnly, endpoint(require("./monthlyFees")));
function endpoint(fn) {
  return async (req, res) => {
    try {
      res.set("Cache-Control", "no-store").json(await fn(req));
    } catch (e) {
      if (e.code === 11000)
        return res
          .status(409)
          .json({ message: "An entry already exists. Refresh and check." });
      const status = e.status || (e.name === "CastError" ? 400 : 500);
      if (status === 500) console.error("Member services:", e.message);
      res
        .status(status)
        .json({
          message: status === 500 ? "Request failed. Please retry." : e.message,
        });
    }
  };
}
function day(value) {
  if (
    typeof value !== "string" ||
    !monthDays(value.slice(0, 7)).includes(value)
  )
    throw problem(400, "Choose a valid date.");
  return value;
}
function details(value, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw problem(400, "Enter a short description.");
  return value.trim();
}
function studentFilter(id) {
  return {
    _id: id,
    role: "student",
    accountStatus: { $nin: ["blocked", "inactive"] },
  };
}
async function student(req, session) {
  const s = await Student.findOne(studentFilter(req.user.id))
    .select("studentId fullName seat preferredShift joiningDate")
    .session(session || null);
  if (!s) throw problem(403, "An eligible student account is required.");
  return s;
}
const lineup=require("./lineup");
async function seatChoices(session) {
  const seats = await Seat.find()
    .select("seatNumber seatType status student allocations")
    .sort({ seatNumber: 1 })
    .session(session || null)
    .lean();
  return Object.fromEntries(
    shifts.map((shift) => [
      shift,
      seats
        .filter((s) => available(s, shift))
        .map((s) => ({ id: s._id, number: s.seatNumber, type: s.seatType })),
    ]),
  );
}
router.get(
  "/coverage",
  endpoint(async (req) => {
    const s = await student(req);
    return {
      periods: await coverage({student:s._id}),
      today: dateAt(Date.now()),
    };
  }),
);
router.get(
  "/mine",
  endpoint(async (req) => {
    const s = await student(req);
    const [receipts, leaves, issues, queue, choices, seat] = await Promise.all([
      Receipt.find({ student: s.id, voidedAt: null }).sort({ createdAt: -1 }).lean(),
      Leave.find({ student: s.id }).sort({ day: -1 }).lean(),
      Issue.find({ student: s.id }).sort({ createdAt: -1 }).lean(),
      lineup(),
      seatChoices(),
      s.seat && Seat.findById(s.seat).select("seatNumber").lean(),
    ]);
    const own = queue.find((q) => String(q.student._id) === s.id);
    const periods = summarize(receipts, await FeeCharge.find({student:s._id}).lean());
    return {
      feeCycle:monthlyCycle(s.joiningDate,periods,dateAt(Date.now())), periods,
      receipts,
      leaves,
      issues,
      seat: seat?.seatNumber,
      shift: s.preferredShift,
      shifts,
      today: dateAt(Date.now()),
      full: shifts.filter((shift) => !choices[shift].length),
      waiting: own && {
        shift: own.shift,
        position: queue.filter((q) => q.shift === own.shift).indexOf(own) + 1,
      },
    };
  }),
);
router.get(
  "/admin",
  adminOnly,
  endpoint(async () => {
    const [students, receipts, leaves, issues, queue, choices] =
      await Promise.all([
        Student.find({ role: "student" })
          .select("studentId fullName mobile monthlyFeePaise accountStatus joiningDate")
          .sort({ studentId: 1 })
          .lean(),
        Receipt.find({ voidedAt: null }).sort({ createdAt: -1 }).lean(),
        Leave.find()
          .populate("student", "studentId fullName")
          .sort({ day: -1 })
          .lean(),
        Issue.find()
          .populate("student", "studentId fullName")
          .sort({ createdAt: -1 })
          .lean(),
        lineup(),
        seatChoices(),
      ]);
    const periods = summarize(receipts, await FeeCharge.find().lean());
    const byStudent = new Map();
    for (const period of periods) {
      const id = String(period.student);
      if (!byStudent.has(id)) byStudent.set(id,[]);
      byStudent.get(id).push(period);
    }
    for (const s of students)
      s.feeCycle = monthlyCycle(s.joiningDate,byStudent.get(String(s._id)) || [],dateAt(Date.now()));
    return {
      periods,
      students,
      receipts,
      leaves,
      issues,
      queue,
      choices,
      shifts,
      today: dateAt(Date.now()),
    };
  }),
);
router.put("/admin/students/:id/fee-settings", adminOnly, endpoint(async req => {
  const joiningDate = day(req.body.joiningDate);
  if (joiningDate > dateAt(Date.now())) throw problem(400,"Choose a joining date up to today.");
  const rate=String(req.body.amount);
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(rate) || Number(rate)<=0)
    throw problem(400,"Enter the full monthly fee in rupees.");
  const result = await Student.updateOne({_id:req.params.id,role:"student",
    joiningDate:req.body.previousDate || null,monthlyFeePaise:req.body.previousRate ?? null},
    {$set:{joiningDate, monthlyFeePaise:Math.round(Number(rate)*100)}});
  if (!result.matchedCount) throw problem(409,"Fee settings changed. Reopen this profile.");
  return {success:true};
}));
router.post(
  "/fees",
  adminOnly,
  endpoint(async (req) => {
    const { student: id, amount, mode, requestId } = req.body;
    const from = day(req.body.from),
      through = day(req.body.through);
    if (
      through < from ||
      !["Cash", "UPI"].includes(mode) ||
      !/^\d{1,7}(\.\d{1,2})?$/.test(String(amount)) ||
      Number(amount) <= 0 ||
      !/^[a-f0-9-]{36}$/i.test(requestId || "")
    )
      throw problem(400, "Check payment amount, mode and period.");
    const amountPaise = Math.round(Number(amount) * 100);
    return mongoose.connection.transaction(async (session) => {
      const s = await Student.findOneAndUpdate(
        { _id: id, role: "student" },
        { $inc: { __v: 1 } },
        { session },
      ).select("fullName studentId joiningDate monthlyFeePaise");
      if (!s) throw problem(404, "Student not found.");
      const prior = await Receipt.findOne({ requestId }).session(session);
      if (prior) {
        if (prior.voidedAt) throw problem(409, "This receipt was cancelled.");
        if (
          String(prior.student) !== String(id) ||
          prior.from !== from ||
          prior.through !== through ||
          prior.mode !== mode ||
          prior.amountPaise !== amountPaise
        )
          throw problem(
            409,
            "Payment details changed. Refresh before recording.",
          );
        return prior;
      }
      const receipts = await Receipt.find({student:id,voidedAt:null}).session(session).lean();
      const charges = await FeeCharge.find({student:id}).session(session).lean();
      const cycle = monthlyCycle(s.joiningDate,summarize(receipts,charges),dateAt(Date.now()));
      if (!["Paid","Due","Unpaid"].includes(cycle.status) || cycle.from !== from || cycle.through !== through)
        throw problem(409,"This month is already paid or the due period changed. Refresh the profile.");
      if ((cycle.remaining || s.monthlyFeePaise) !== amountPaise)
        throw problem(400,"Check the monthly amount in fee settings and refresh the profile.");
      const [saved] = await Receipt.create(
        [
          {
            student: id,
            name: s.fullName,
            libraryId: s.studentId,
            receivedBy: req.user.id,
            from,
            through,
            amountPaise,
            mode,
            requestId,
          },
        ],
        { session },
      );
      return saved;
    });
  }),
);
router.post(
  "/waiting",
  endpoint(async (req) => {
    const { shift } = req.body;
    return mongoose.connection.transaction(async (session) => {
      const s = await Student.findOneAndUpdate(
        studentFilter(req.user.id),
        { $inc: { __v: 1 } },
        { session },
      );
      if (
        !s ||
        s.seat ||
        !shifts.includes(shift) ||
        (s.preferredShift && s.preferredShift !== shift)
      )
        throw problem(
          409,
          "Choose your registered shift before seat allocation.",
        );
      if ((await seatChoices(session))[shift].length)
        throw problem(409, "Seats are available. Use the dashboard seat map.");
      await Queue.create([{ student: s.id, shift }], { session });
      return { success: true };
    });
  }),
);
router.delete(
  "/waiting",
  endpoint(async (req) => {
    await Queue.deleteOne({ student: req.user.id });
    return { success: true };
  }),
);
router.post(
  "/offer",
  adminOnly,
  endpoint(async (req) =>
    mongoose.connection.transaction(async (session) => {
      const head = (await lineup(session)).find(
        (q) => q.shift === req.body.shift,
      );
      if (
        !head ||
        String(head._id) !== req.body.entry ||
        !mongoose.isObjectIdOrHexString(req.body.seatId)
      )
        throw problem(409, "Queue changed. Refresh before allocating.");
      return allocate(
        {
          studentId: head.student._id,
          shift: head.shift,
          seatId: req.body.seatId,
        },
        req.user.id,
        session,
      );
    }),
  ),
);
router.post(
  "/leave",
  endpoint(async (req) => {
    const from = day(req.body.from),
      through = day(req.body.through),
      reason = details(req.body.reason, 300);
    const length = (Date.parse(through) - Date.parse(from)) / 86400000 + 1;
    if (length < 1 || length > 31)
      throw problem(400, "Choose a range of 1–31 days.");
    return mongoose.connection.transaction(async (session) => {
      const s = await student(req, session),
        p = await Period.findOne({ student: s.id, end: null }).session(session);
      if (!s.seat || !p) throw problem(409, "An assigned shift is required.");
      if (Date.now() >= bounds(from, p.shift)[1])
        throw problem(400, "This shift has already ended.");
      const docs = Array.from({ length }, (_, i) => ({
        student: s._id,
        shift: p.shift,
        reason,
        day: new Date(Date.parse(from) + i * 86400000)
          .toISOString()
          .slice(0, 10),
      }));
      if (
        await Mark.exists({
          student: s._id,
          day: { $in: docs.map((d) => d.day) },
        }).session(session)
      )
        throw problem(409, "Already present on a selected day.");
      await Leave.insertMany(docs, { session });
      return { success: true };
    });
  }),
);
router.patch(
  "/leave/:id",
  adminOnly,
  endpoint(async (req) => {
    const status = req.body.status;
    if (!["Approved", "Rejected"].includes(status))
      throw problem(400, "Invalid decision.");
    const row = await Leave.findOneAndUpdate(
      { _id: req.params.id, status: "Pending" },
      { $set: { status, reviewedBy: req.user.id } },
      { returnDocument: "after" },
    );
    if (!row) throw problem(409, "Request was already reviewed.");
    return row;
  }),
);
router.post(
  "/issues",
  endpoint(async (req) => {
    const s = await student(req),
      seat =
        s.seat &&
        (await Seat.findOne({
          _id: s.seat,
          $or: [{ student: s._id }, { "allocations.student": s._id }],
        }).select("seatNumber"));
    if (!seat) throw problem(409, "An assigned seat is required.");
    const issue = await Issue.create({
      student: s._id,
      seatNumber: seat.seatNumber,
      description: details(req.body.description, 500),
    });
    require("../updates/seatAlerts").notifySeatIssue(issue._id).catch(() => console.warn("Seat alert delivery failed"));
    return issue;
  }),
);
router.patch(
  "/issues/:id",
  adminOnly,
  endpoint(async (req) => {
    const status = req.body.status;
    if (!["In progress", "Resolved"].includes(status))
      throw problem(400, "Invalid status.");
    const previous =
      status === "In progress" ? ["Open"] : ["Open", "In progress"];
    const record = await Issue.findOneAndUpdate(
      { _id: req.params.id, status: { $in: previous } },
      { $set: { status } },
      { returnDocument: "after" },
    );
    if (!record)
      throw problem(409, "Issue status changed. Refresh before updating.");
    return record;
  }),
);
async function checkAdmin(req) {
  if (!await Student.exists({ _id: req.user.id, role: "admin", accountStatus: { $nin: ["blocked", "inactive"] } }))
    throw problem(403, "Active admin required.");
}
for (const [path, Model] of [["queue", Queue], ["leave", Leave], ["issues", Issue]]) {
  router.delete("/records/" + path + "/:id", adminOnly, endpoint(async (req) => {
    await checkAdmin(req);
    const filter = { _id: req.params.id };
    if (Model !== Queue) {
      if (typeof req.body?.status !== "string") throw problem(400, "Choose a current record.");
      filter.status = req.body.status;
    }
    const result = await Model.deleteOne(filter);
    if (!result.deletedCount) throw problem(409, "Entry changed or already removed. Refresh the list.");
    return { success: true };
  }));
}
router.delete("/records/fees/:id", adminOnly, endpoint(async (req) => {
  await checkAdmin(req);
  const voidReason = details(req.body?.reason, 200);
  const result = await Receipt.updateOne({ _id: req.params.id, voidedAt: null }, {
    $set: { voidedAt: new Date(), voidedBy: req.user.id, voidReason }
  });
  if (!result.matchedCount) throw problem(409, "Receipt already removed or unavailable.");
  return { success: true };
}));
module.exports = router;

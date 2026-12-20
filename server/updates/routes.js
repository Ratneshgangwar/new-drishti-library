const feed=require("./feed");
const lineup = require("../memberServices/lineup");
const router = require("express").Router();
const db = require("mongoose");
const { timingSafeEqual, createHash } = require("crypto");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const Student = require("../models/Student");
const Seat = require("../models/Seat");
const SeatRequest = require("../models/SeatRequest");
const { coverage } = require("../memberServices/ledger");
const { Leave, Issue } = require("../memberServices/models");
const { Notice, Change, Device } = require("./models");
const { renewal, keys, validSubscription, deliver } = require("./reminders");
const { dateAt, monthDays } = require("../attendance/calendar");
const { setShift } = require("../attendance/store");
const { shifts, available, problem } = Seat.studyShifts;
const endpoint = (fn) => async (req, res) => {
  try {
    res.set("Cache-Control", "no-store").json(await fn(req));
  } catch (e) {
    const status =
      e.code === 11000 ? 409 : e.status || (e.name === "CastError" ? 400 : 500);
    if (status === 500) console.error("Library updates:", e.name);
    res.status(status).json({
      message:
        e.code === 11000
          ? "A pending request already exists."
          : status === 500
            ? "Unable to load updates. Try again."
            : e.message,
    });
  }
};
const today = () => dateAt(Date.now());
const live = (audience) => ({
  archived: false,
  audience,
  from: { $lte: today() },
  through: { $gte: today() },
});
router.get(
  "/public",
  endpoint(() =>
    Notice.find(live("Public"))
      .sort({ createdAt: -1 })
      .select("kind title message through")
      .lean(),
  ),
);
const digest = (s) => createHash("sha256").update(s).digest();
router.post(
  "/dispatch",
  endpoint(async (req) => {
    const secret = process.env.REMINDER_CRON_SECRET;
    if (
      !secret ||
      !timingSafeEqual(
        digest("Bearer " + secret),
        digest(req.get("authorization") || ""),
      )
    )
      throw problem(403, "Scheduler authorization required.");
    return deliver();
  }),
);
router.use(auth);
require("./seatAlerts").mount(router, endpoint);
async function member(id, session = null) {
  const row = await Student.findOne({
    _id: id,
    role: "student",
    accountStatus: { $nin: ["inactive", "blocked"] },
  })
    .select("seat preferredShift joiningDate monthlyFeePaise fullFeeBeforeSeat")
    .session(session);
  if (!row) throw problem(403, "Student account required.");
  return row;
}
router.get(
  "/mine",
  endpoint(async (req) => {
    const s = await member(req.user.id),
      filter = { student: s._id };
    const feedFilter={...filter,...feed.visible};
    const recent = (q) => q.sort({ updatedAt: -1 }).limit(5).lean();
    const [receipts, seat, leave, issues, changes, notices] = await Promise.all(
      [
        coverage({ ...filter, through: { $gte: today() } }),
        recent(
          SeatRequest.find(feedFilter)
            .populate("seat", "seatNumber")
            .select("seat updatedAt status shift"),
        ),
        recent(Leave.find(feedFilter).select("day updatedAt status")),
        recent(Issue.find(feedFilter).select("seatNumber updatedAt status")),
        recent(Change.find(filter)),
        Notice.find(
          live({
            $in: ["Public", "Students", s.preferredShift].filter(Boolean),
          }),
        )
          .sort({ createdAt: -1 })
          .lean(),
      ],
    );
    const queue = s.seat
      ? []
      : await lineup(null, s.preferredShift ? { shift: s.preferredShift } : {});
    const own = queue.find((q) => s._id.equals(q.student._id));
    const waiting = own
      ? {
          shift: own.shift,
          position: queue.filter((q) => q.shift === own.shift).indexOf(own) + 1,
        }
      : null;
    const updates = [
      ...seat.map((r) => ({
        id: "seat-" + r._id,
        text: "Seat " + (r.seat?.seatNumber || "request") + " · " + r.status,
        at: r.updatedAt,
        link: "/dashboard#seat-updates",
      })),
      ...leave.map((r) => ({
        id: "leave-" + r._id,
        text: "Leave for " + r.day + " · " + r.status,
        at: r.updatedAt,
        link: "/member-services?tab=leave",
      })),
      ...issues.map((r) => ({
        id: "issues-" + r._id,
        text: "Seat issue " + r.seatNumber + " · " + r.status,
        at: r.updatedAt,
        link: "/member-services?tab=issues",
      })),
      ...changes.filter(r=>r.status!==r.hiddenFeedStatus).map((r) => ({
        id: "changes-" + r._id,
        text: (r.targetSeat ? "Seat change to " + r.targetSeatNumber : "Shift change to " + r.requested) + " · " + r.status,
        at: r.updatedAt,
        link: "/dashboard/updates#" + (r.targetSeat ? "seat-change" : "shift-change"),
      })),
    ]
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 8);
    return {
      waiting,
      updates,
      notices,
      changes,
      renewal: renewal(receipts, today()),
      shift: s.preferredShift,
      allocated: Boolean(s.seat),
      shifts,
    };
  }),
);
router.post(
  "/changes",
  endpoint(async (req) =>
    db.connection.transaction(async (session) => {
      const s = await member(req.user.id, session),
        movingSeat = req.body.seatId !== undefined,
        target = movingSeat ? s.preferredShift : req.body.shift;
      if (
        !s.seat ||
        !s.preferredShift ||
        !shifts.includes(target) ||
        (!movingSeat && target === s.preferredShift)
      )
        throw problem(400, "Choose a different shift for your assigned seat.");
      await require("../memberServices/payments").requireSeatPayment(s, session);
      const seat = await Seat.findById(s.seat).session(session);
      if (!seat) throw problem(409, "Seat allocation has changed.");
      let destination;
      if (movingSeat) {
        if (!db.isObjectIdOrHexString(req.body.seatId) || seat._id.equals(req.body.seatId))
          throw problem(400, "Select a different seat.");
        destination = await Seat.findById(req.body.seatId).session(session);
        if (!destination || !available(destination, target))
          throw problem(409, "The requested seat is no longer available for your timing.");
      }
      await Change.create(
        [
          {
            student: s._id,
            seat: seat._id,
            seatNumber: seat.seatNumber,
            targetSeat: destination?._id,
            targetSeatNumber: destination?.seatNumber,
            previous: s.preferredShift,
            requested: target,
          },
        ],
        { session },
      );
      return { success: true };
    }),
  ),
);
router.get(
  "/admin",
  admin,
  endpoint(async () => ({
    feed: await feed.list(),
    notices: await Notice.find().sort({ createdAt: -1 }).lean(),
    shifts,
    changes: await Change.find({ status: "Pending" })
      .populate("student", "fullName studentId")
      .sort({ createdAt: 1 })
      .lean(),
  })),
);
async function currentAdmin(id){
 if(!await Student.exists({_id:id,role:"admin",accountStatus:{$nin:["blocked","inactive"]}}))throw problem(403,"Active admin required.");
}
router.delete("/changes/:id", admin, endpoint(async req => {
 await currentAdmin(req.user.id);
 const result = await Change.deleteOne({ _id: req.params.id, status: "Pending" });
 if (!result.deletedCount) throw problem(409, "Shift request already handled.");
 return {success:true};
}));
router.delete("/notices/:id",admin,endpoint(async req=>{
 await currentAdmin(req.user.id);
 const result=await Notice.deleteOne({_id:req.params.id});
 if(!result.deletedCount)throw problem(404,"Notice already removed.");
 return {success:true};
}));
router.delete("/feed/:type/:id",admin,endpoint(async req=>{
 await currentAdmin(req.user.id);
 const model=feed.sources.get(req.params.type);
 if(!model||typeof req.body?.status!=="string")throw problem(400,"Choose an update.");
 const result=await model.updateOne({_id:req.params.id,status:req.body.status},{$set:{hiddenFeedStatus:req.body.status}},{timestamps:false});
 if(!result.matchedCount)throw problem(409,"Update changed. Refresh the list.");
 return {success:true};
}));
router.post("/feed/clear",admin,endpoint(async req => {
  await currentAdmin(req.user.id);
  const inclusive=req.body?.through !== undefined;
  const day=inclusive ? req.body.through : req.body?.before;
  if(typeof day!=="string" || !monthDays(day.slice(0,7)).includes(day) || day>today())
    throw problem(400,"Choose today or an earlier date (India time).");
  const cutoff=new Date(Date.parse(day+"T00:00:00+05:30")+(inclusive?86400000:0));
  let cleared=0;
  for(const model of feed.sources.values()){
    const result=await model.collection.updateMany(
      {...feed.visible,updatedAt:{$lt:cutoff}},
      [{$set:{hiddenFeedStatus:"$status"}}]
    );
    cleared+=result.modifiedCount;
  }
  return {success:true,cleared};
}));
router.post(
  "/notices",
  admin,
  endpoint(async (req) => {
    const { kind, audience, from, through } = req.body;
    const title = String(req.body.title || "").trim(),
      message = String(req.body.message || "").trim();
    if (
      !["Notice", "Offer"].includes(kind) ||
      !["Public", "Students", ...shifts].includes(audience) ||
      !title ||
      title.length > 100 ||
      !message ||
      message.length > 600 ||
      ![from, through].every(
        (d) => typeof d === "string" && monthDays(d.slice(0, 7)).includes(d),
      ) ||
      from > through
    )
      throw problem(400, "Check notice dates, text and audience.");
    return Notice.create({ kind, audience, title, message, from, through });
  }),
);
router.patch(
  "/notices/:id/archive",
  admin,
  endpoint(async (req) => {
    await Notice.updateOne(
      { _id: req.params.id },
      { $set: { archived: true } },
    );
    return { success: true };
  }),
);
router.patch(
  "/changes/:id",
  admin,
  endpoint(async (req) =>
    db.connection.transaction(async (session) => {
      const status = req.body.status;
      if (!["Approved", "Rejected"].includes(status))
        throw problem(400, "Choose approve or reject.");
      const change = await Change.findOne({
        _id: req.params.id,
        status: "Pending",
      }).session(session);
      if (!change) throw problem(409, "Request already reviewed.");
      if (status === "Approved") {
        const s = await member(change.student, session),
          seat = await Seat.findById(change.seat).session(session);
        if (
          !s.seat?.equals(change.seat) ||
          s.preferredShift !== change.previous ||
          seat?.status !== "OCCUPIED"
        )
          throw problem(
            409,
            "Assignment changed. Reject this request and use the current allocation.",
          );
        const held = seat.allocations.filter((a) => s._id.equals(a.student));
        const legacy = s._id.equals(seat.student) && !seat.allocations.length;
        if (
          !(held.length === 1 && held[0].shift === change.previous) &&
          !legacy
        )
          throw problem(409, "The original allocation has changed.");
        const others = seat.allocations.filter((a) => !s._id.equals(a.student));
        if (change.targetSeat) {
          const destination = await Seat.findById(change.targetSeat).session(session);
          if (!destination || !available(destination, change.requested))
            throw problem(409, "The requested seat is no longer available for your timing.");
          destination.allocations.push({ student: s._id, shift: change.requested });
          destination.status = "OCCUPIED";
          if (legacy) seat.student = null;
          seat.allocations = others;
          seat.status = others.length || seat.student ? "OCCUPIED" : "AVAILABLE";
          s.seat = destination._id;
          await destination.save({ session });
        } else {
          if (!available({status: others.length ? "OCCUPIED" : "AVAILABLE", allocations: others,
            student: legacy ? null : seat.student}, change.requested))
            throw problem(409, "This seat is occupied during the requested timing.");
          if (legacy) seat.student = null;
          seat.allocations = [...others, { student: s._id, shift: change.requested }];
        }
        s.preferredShift = change.requested;
        await seat.save({ session });
        await s.save({ session });
        await setShift(s._id, change.requested, session);
      }
      change.status = status;
      await change.save({ session });
      return { success: true };
    }),
  ),
);
router.get(
  "/push/key",
  endpoint(async (req) => {
    await member(req.user.id);
    return { publicKey: (await keys()).publicKey };
  }),
);
router.post(
  "/push",
  endpoint(async (req) => {
    const s = await member(req.user.id),
      sub = req.body;
    if (!validSubscription(sub))
      throw problem(400, "Unsupported push subscription.");
    await Device.updateOne(
      { endpoint: sub.endpoint },
      {
        $set: {
          student: s._id,
          keys: { auth: sub.keys.auth, p256dh: sub.keys.p256dh },
        },
      },
      { upsert: true },
    );
    return { success: true };
  }),
);
router.delete(
  "/push",
  endpoint(async (req) => {
    await Device.deleteOne({
      student: req.user.id,
      endpoint: String(req.body.endpoint),
    });
    return { success: true };
  }),
);
module.exports = router;

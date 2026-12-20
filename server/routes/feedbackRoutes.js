const express = require("express");
const mongoose = require("mongoose");
const auth = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const Student = require("../models/Student");

const { isR2Key, getR2SignedUrl } = require("../utils/r2Storage");

const router = express.Router();
const Feedback = mongoose.model(
  "LibraryFeedback",
  new mongoose.Schema(
    {
      requestId: { type: String, required: true, unique: true },
      source: { type: String, enum: ["Student", "Visitor"], required: true },
      student: { type: mongoose.Schema.Types.ObjectId, ref: "Student" },
      name: { type: String, required: true },
      libraryId: String,
      email: String,
      mobile: String,
      course: String,
      seatNumber: String,
      shift: String,
      accountStatus: String,
      publicReview: Boolean,
      showPhoto: Boolean,
      rating: { type: Number, min: 1, max: 5 },
      category: String,
      message: { type: String, required: true },
    },
    { timestamps: true },
  ),
);

function optionalLogin(req, res, next) {
  return req.headers.authorization === undefined
    ? next()
    : auth(req, res, next);
}
const clean = (value) => (typeof value === "string" ? value.trim() : "");

router.post(["/", "/reviews"], optionalLogin, async (req, res, next) => {
  const publicReview = req.path.replace(/\/$/, "") === "/reviews";
  const body = req.body || {};
  const requestId = clean(body.requestId);
  const message = clean(body.message);
  const category = publicReview ? "Library review" : clean(body.category);
  if (
    publicReview &&
    (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5)
  )
    return res.status(400).json({ message: "Choose a rating from 1 to 5." });
  if (
    !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(requestId) ||
    !message ||
    message.length > 2000 ||
    (!publicReview &&
      !["Facilities", "Seats & timings", "Staff", "Website", "Other"].includes(
        category,
      ))
  )
    return res.status(400).json({
      message: "Choose a topic and enter feedback of up to 2,000 characters.",
    });
  try {
    let identity;
    if (req.user) {
      if (req.user.role !== "student")
        return res
          .status(403)
          .json({ message: "A student account is required." });
      const s = await Student.findById(req.user.id)
        .select(
          "studentId fullName email mobile course seat preferredShift accountStatus",
        )
        .populate("seat", "seatNumber")
        .lean();
      if (!s)
        return res
          .status(403)
          .json({ message: "Student account unavailable." });
      identity = {
        source: "Student",
        student: s._id,
        name: s.fullName,
        libraryId: s.studentId,
        email: s.email,
        mobile: s.mobile,
        course: s.course,
        seatNumber: s.seat?.seatNumber,
        shift: s.preferredShift,
        accountStatus: s.accountStatus,
      };
    } else {
      const name = clean(body.name),
        email = clean(body.email),
        mobile = clean(body.mobile);
      if (
        !name ||
        name.length > 100 ||
        email.length > 254 ||
        (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
        (mobile && !/^\d{10}$/.test(mobile))
      )
        return res
          .status(400)
          .json({ message: "Enter your name and check your contact details." });
      identity = { source: "Visitor", name, email, mobile };
    }
    await Feedback.create({
      ...identity,
      category,
      message,
      requestId,
      publicReview,
      showPhoto:
        publicReview &&
        identity.source === "Student" &&
        body.showPhoto === true,
      rating: publicReview ? body.rating : undefined,
    });
    return res.status(201).json({ success: true });
  } catch (err) {
    if (err.code === 11000) return res.json({ success: true });
    return next(err);
  }
});

router.get("/reviews", list(true));
router.get("/", auth, admin, list(false));

router.delete("/reviews/:id", auth, admin, async (req, res, next) => {
  try {
    if (!/^[a-f0-9]{24}$/i.test(req.params.id))
      return res.status(400).json({ message: "Invalid review ID." });
    await Feedback.deleteOne({ _id: req.params.id, publicReview: true });
    return res.sendStatus(204);
  } catch (err) {
    return next(err);
  }
});

async function reviewerPhoto(photo) {
  if (!photo) return "";
  if (isR2Key(photo.publicId)) {
    try {
      return await getR2SignedUrl(photo.publicId);
    } catch {
      return "";
    }
  }
  return /^(https?:\/\/|\/uploads\/|uploads\/)/i.test(photo.url || "")
    ? photo.url
    : "";
}

function list(publicOnly) {
  return async (req, res, next) => {
    try {
      const before = req.query.before;
      if (
        before !== undefined &&
        (typeof before !== "string" || !/^[a-f\d]{24}$/i.test(before))
      )
        return res.status(400).json({ message: "Invalid page." });
      const size = publicOnly && req.query.preview === "1" ? 3 : 25;
      const filter = publicOnly ? { publicReview: true } : {};
      if (before) filter._id = { $lt: before };
      const rows = await Feedback.find(filter)
        .sort({ _id: -1 })
        .limit(size + 1)
        .select(
          publicOnly
            ? "name rating message createdAt source student showPhoto"
            : "-requestId -__v",
        )
        .lean();
      const page = rows.slice(0, size);
      const canShowPhoto = (row) =>
        row.source === "Student" &&
        row.student &&
        (!publicOnly || row.showPhoto);
      const ids = [
        ...new Set(page.filter(canShowPhoto).map((row) => String(row.student))),
      ];
      const students = ids.length
        ? await Student.find({ _id: { $in: ids }, role: "student" })
            .select("photo")
            .lean()
        : [];
      const photos = new Map(
        await Promise.all(
          students.map(async (s) => [
            String(s._id),
            await reviewerPhoto(s.photo),
          ]),
        ),
      );
      const items = page.map((row) => {
        const photoUrl = canShowPhoto(row)
          ? photos.get(String(row.student)) || ""
          : "";
        if (!publicOnly) return { ...row, photoUrl };
        const { _id, name, rating, message, createdAt, source } = row;
        return { _id, name, rating, message, createdAt, source, photoUrl };
      });
      let summary;
      if (publicOnly && !before) {
        const [stats] = await Feedback.aggregate([
          {$match:{publicReview:true,rating:{$gte:1,$lte:5}}},
          {$group:{_id:null,average:{$avg:"$rating"},count:{$sum:1}}}
        ]);
        summary = {average:stats?.average ?? null,count:stats?.count ?? 0};
      }
      return res.json({
        summary, items,
        next: rows.length > size ? items[size - 1]._id : null,
      });
    } catch (err) {
      return next(err);
    }
  };
}
module.exports = router;

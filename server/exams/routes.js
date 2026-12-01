const express = require("express");
const mongoose = require("mongoose");
const auth = require("../middleware/authMiddleware");
const Student = require("../models/Student");
const { dateAt, monthDays } = require("../attendance/calendar");

const travel = require("./travel");
const { Schema } = mongoose;
const travelQuestion = new Schema({
  origin: String,
  destination: String,
  text: String,
  askedAt: Date,
  answer: String,
  answeredAt: Date,
  answeredBy: Schema.Types.ObjectId,
});
const schema = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    name: String,
    nameKey: String,
    registration: { type: String, enum: ["Preparing", "Registered"] },
    date: { type: String, default: "" },
    questions: [travelQuestion],
    group: travel.groupSchema,
  },
  { timestamps: true },
);
schema.index({ student: 1, nameKey: 1 }, { unique: true });
const Exam = mongoose.model("StudentExam", schema);
const router = express.Router();
router.use(auth);
const fail = (status, message) => Object.assign(new Error(message), { status });
function route(role, fn) {
  return async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const user = await Student.findOne({
        _id: req.user.id,
        role,
        accountStatus: { $nin: ["blocked", "inactive"] },
      })
        .select("_id")
        .lean();
      if (!user) throw fail(403, "This account cannot access this section.");
      res.json(await fn(req, user._id));
    } catch (e) {
      const status =
        e.code === 11000
          ? 409
          : e.status || (e.name === "CastError" ? 400 : 500);
      if (status === 500) console.error("Exam help:", e.name);
      res.status(status).json({
        message:
          e.code === 11000
            ? "Exam already added. Use Edit details to update it."
            : status === 500
              ? "Unable to load exams. Please retry."
              : e.message,
      });
    }
  };
}
function field(raw, max, label) {
  if (typeof raw !== "string" || !raw.trim() || raw.trim().length > max)
    throw fail(400, "Check " + label + ".");
  return raw.trim();
}
function details(body) {
  const name = field(body.name, 100, "exam name").replace(/\s+/g, " ");
  const date = body.date ?? "";
  if (
    typeof date !== "string" ||
    (date && !monthDays(date.slice(0, 7)).includes(date))
  )
    throw fail(400, "Choose a valid exam date.");
  if (!["Registered", "Preparing"].includes(body.registration))
    throw fail(400, "Choose your form status.");
  return {
    name,
    nameKey: name.normalize("NFKC").toLowerCase(),
    registration: body.registration,
    date,
  };
}
router.get(
  "/summary",
  route("student", async (req, student) => {
    const today = dateAt(Date.now());
    return {
      today,
      next: await Exam.findOne({ student, date: { $gte: today } })
        .select("name date")
        .sort({ date: 1 })
        .lean(),
    };
  }),
);
router.get(
  "/mine",
  route("student", async (req, student) => ({
    today: dateAt(Date.now()),
    exams: await Exam.find({ student })
      .select("-student -nameKey -questions.answeredBy")
      .sort({ createdAt: -1 })
      .lean(),
  })),
);
router.post(
  "/",
  route("student", async (req, student) => {
    await Exam.create({ student, ...details(req.body) });
    return { success: true };
  }),
);
router.patch(
  "/:id",
  route("student", async (req, student) => {
    const fields = details(req.body);
    await mongoose.connection.transaction(async (session) => {
      const exam = await Exam.findOne({ _id: req.params.id, student }).session(
        session,
      );
      if (!exam) throw fail(404, "Exam not found.");
      if (
        exam.group &&
        (exam.nameKey !== fields.nameKey ||
          exam.date !== fields.date ||
          exam.registration !== fields.registration)
      ) {
        const token = exam.group.token;
        await travel.Connection.deleteMany({
          $or: [{ sender: token }, { receiver: token }],
        }).session(session);
        exam.group = undefined;
      }
      Object.assign(exam, fields);
      await exam.save({ session });
    });
    return { success: true };
  }),
);
router.post(
  "/:id/questions",
  route("student", async (req, student) => {
    const input = req.body;
    const question = {
      _id: field(input.requestId, 24, "question reference"),
      origin: field(input.origin, 120, "departure town or bus stand"),
      destination: field(input.destination, 180, "exam centre or city"),
      text: field(input.text, 600, "travel question"),
      askedAt: new Date(),
    };
    if (!mongoose.isObjectIdOrHexString(question._id))
      throw fail(400, "Invalid question reference.");
    const saved = await Exam.updateOne(
      { _id: req.params.id, student, "questions._id": { $ne: question._id } },
      { $push: { questions: question } },
    );
    if (!saved.matchedCount) {
      const prior = await Exam.findOne(
        { _id: req.params.id, student, "questions._id": question._id },
        { "questions.$": 1 },
      ).lean();
      if (!prior) throw fail(404, "Exam not found.");
      if (
        ["origin", "destination", "text"].some(
          (k) => question[k] !== prior.questions[0][k],
        )
      )
        throw fail(409, "Question changed. Refresh before sending.");
    }
    return { success: true };
  }),
);
router.get(
  "/admin",
  route("admin", async () => {
    const exams = await Exam.find().select("name nameKey date registration questions student")
      .populate({path:"student",select:"studentId fullName preferredShift seat",populate:{path:"seat",select:"seatNumber"}})
      .sort({nameKey:1,createdAt:1}).lean();
    const students=exams.filter(e=>e.student).map(e=>({
      id:e._id,examKey:e.nameKey,examName:e.name,date:e.date,registration:e.registration,
      student:e.student._id,name:e.student.fullName,libraryId:e.student.studentId,
      shift:e.student.preferredShift,seat:e.student.seat?.seatNumber
    })).sort((a,b)=>a.name.localeCompare(b.name,"en")||a.libraryId.localeCompare(b.libraryId));
    const totals=new Map();
    for(const e of exams){
      if(!totals.has(e.nameKey))totals.set(e.nameKey,{_id:e.nameKey,name:e.name,registered:0,preparing:0});
      totals.get(e.nameKey)[e.registration==="Registered"?"registered":"preparing"]++;
    }
    const counts=[...totals.values()];
    const questions=exams.filter(e=>e.questions.length);
    const entries = questions.flatMap((e) =>
      e.questions.map((q) => ({
        examId: e._id,
        name: e.name,
        date: e.date,
        student: e.student?.fullName,
        libraryId: e.student?.studentId,
        id: q._id,
        origin: q.origin,
        destination: q.destination,
        text: q.text,
        askedAt: q.askedAt,
        answer: q.answer,
      })),
    );
    entries.sort(
      (a, b) =>
        Number(Boolean(a.answer)) - Number(Boolean(b.answer)) ||
        b.askedAt - a.askedAt,
    );
    return { counts, students, questions: entries };
  }),
);
router.patch(
  "/:id/questions/:qid/answer",
  route("admin", async (req, admin) => {
    const answer = field(req.body.answer, 1000, "reply");
    const saved = await Exam.updateOne(
      {
        _id: req.params.id,
        questions: {
          $elemMatch: { _id: req.params.qid, answer: { $exists: false } },
        },
      },
      {
        $set: {
          "questions.$.answer": answer,
          "questions.$.answeredAt": new Date(),
          "questions.$.answeredBy": admin,
        },
      },
    );
    if (!saved.matchedCount)
      throw fail(
        409,
        "This question has already been answered or is unavailable. Refresh the list.",
      );
    return { success: true };
  }),
);
router.delete(
  "/:id/questions/:qid",
  route("admin", async (req) => {
    const result = await Exam.updateOne(
      { _id: req.params.id, "questions._id": req.params.qid },
      { $pull: { questions: { _id: req.params.qid } } },
    );
    if (!result.modifiedCount) throw fail(404, "Question already removed.");
    return { success: true };
  }),
);
travel.mount(router, Exam, route, field, fail);
module.exports = { router, Exam };

const db = require("mongoose");
const Student = require("../models/Student");
const { dateAt } = require("../attendance/calendar");
const { Schema } = db;
const groupSchema = new Schema(
  {
    token: Schema.Types.ObjectId,
    code: String,
    address: String,
    verifiedAt: Date,
    time: String,
    stand: String,
  },
  { _id: false },
);
const Connection = db.model(
  "ExamTravelContact",
  new Schema(
    {
      _id: String,
      sender: Schema.Types.ObjectId,
      receiver: Schema.Types.ObjectId,
      status: String,
    },
    { timestamps: true },
  ),
);
const key = (a, b) => [String(a), String(b)].sort().join(":");
const active = {
  role: "student",
  accountStatus: { $nin: ["inactive", "blocked"] },
};
function mount(router, Exam, route, field, fail) {
  const norm = (v) =>
    field(v, 80, "centre code")
      .normalize("NFKC")
      .toUpperCase()
      .replace(/\s+/g, "");
  async function own(id, user) {
    const e = await Exam.findOne({ _id: id, student: user }).lean();
    if (!e) throw fail(404, "Exam not found.");
    return e;
  }
  function ready(e) {
    return Boolean(
      e?.registration === "Registered" &&
        e.date >= dateAt(Date.now()) &&
        e.group?.code &&
        e.group?.token,
    );
  }
  function match(e) {
    return {
      student: { $ne: e.student },
      date: e.date,
      registration: "Registered",
      "group.code": e.group.code,
      "group.time": e.group.time,
      _id: { $ne: e._id },
    };
  }
  const examKey = (name) => name.normalize("NFKC").toLowerCase().replace(/[\s‐‑–—-]+/gu, "");
  async function forget(token, session = null) {
    if (token)
      await Connection.deleteMany({
        $or: [{ sender: token }, { receiver: token }],
      }).session(session);
  }
  router.put(
    "/:id/group",
    route("student", async (req, user) => {
      const e = await own(req.params.id, user);
      if (
        e.registration !== "Registered" ||
        !e.date ||
        e.date < dateAt(Date.now())
      )
        throw fail(
          400,
          "Add a current exam date and mark the form as submitted first.",
        );
      const { code, address, time, stand } = req.body;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || req.body.optIn !== true)
        throw fail(400, "Confirm participation and reporting time.");
      const group = {
        token: new db.Types.ObjectId(),
        code: code ? norm(code) : "",
        address: address?.trim() || !code ? field(address, 200, "centre name and full address") : "",
        time,
        stand: stand ? field(stand, 100, "starting point") : "",
      };
      const updated = await Exam.updateOne(
        {
          _id: e._id,
          student: user,
          nameKey: e.nameKey,
          date: e.date,
          registration: "Registered",
          "group.token": e.group?.token ?? null,
        },
        { $set: { group } },
      );
      if (!updated.matchedCount)
        throw fail(409, "Exam changed. Refresh first.");
      await forget(e.group?.token);
      return { success: true };
    }),
  );
  router.delete(
    "/:id/group",
    route("student", async (req, user) => {
      const e = await Exam.findOneAndUpdate(
        { _id: req.params.id, student: user },
        { $unset: { group: 1 } },
        { returnDocument: "before" },
      ).lean();
      if (!e) throw fail(404, "Exam not found.");
      await forget(e.group?.token);
      return { success: true };
    }),
  );
  router.get(
    "/centres/review",
    route("admin", async () => ({
      rows: await Exam.find({
        "group.token": { $exists: true },
      })
        .select("student name date group")
        .populate("student", "fullName studentId")
        .sort({date: -1, name: 1})
        .lean(),
    })),
  );
  router.delete(
    "/centres/:id/membership",
    route("admin", async (req) => {
      if (!db.isObjectIdOrHexString(req.body?.token)) throw fail(400, "Select a membership.");
      await db.connection.transaction(async (session) => {
        const e = await Exam.findOneAndUpdate(
          { _id: req.params.id, "group.token": req.body.token },
          { $unset: { group: 1 } }, { session }
        );
        if (!e) throw fail(409, "Membership changed. Refresh first.");
        await forget(e.group.token, session);
      });
      return { success: true };
    }),
  );
  router.delete(
    "/:id",
    route("admin", async (req) => {
      await db.connection.transaction(async (session) => {
        const e = await Exam.findByIdAndDelete(req.params.id, { session });
        if (!e) throw fail(404, "Exam already removed.");
        await forget(e.group?.token, session);
      });
      return { success: true };
    }),
  );
  router.patch(
    "/:id/centre",
    route("admin", async (req) => {
      const code = norm(req.body.code);
      const token = req.body.token;
      if (!db.isObjectIdOrHexString(token)) throw fail(400, "Select a current membership.");
      await db.connection.transaction(async session => {
        const e = await Exam.findOne({ _id: req.params.id, "group.token": token }).session(session);
        if (!e) throw fail(409, "Membership changed. Refresh first.");
        if (code !== e.group.code) {
          await forget(token, session);
          e.group.token = new db.Types.ObjectId();
          e.group.code = code;
        }
        e.group.verifiedAt = new Date();
        await e.save({ session });
      });
      return { success: true };
    }),
  );
  router.get(
    "/:id/group",
    route("student", async (req, user) => {
      const e = await own(req.params.id, user),
        me = await Student.findById(user).select("mobile fullName studentId").lean();
      const response = {
        account: { name: me?.fullName, libraryId: me?.studentId },
        group: e.group || null,
        masked: me?.mobile ? "••••" + me.mobile.slice(-4) : "",
        peers: [],
      };
      if (!ready(e)) return response;
      const peers = await Exam.find(match(e))
        .select("student group nameKey")
        .populate({ path: "student", match: active, select: "fullName" })
        .lean();
      const connections = await Connection.find({
        $or: [{ sender: e.group.token }, { receiver: e.group.token }],
      }).lean();
      const byKey = new Map(connections.map((c) => [c._id, c]));
      const eligible = peers.filter((p) => p.student && examKey(p.nameKey) === examKey(e.nameKey));
      const shared = eligible.filter(
        (p) =>
          byKey.get(key(e.group.token, p.group.token))?.status === "Accepted",
      );
      const mobiles = await Student.find({
        ...active,
        _id: { $in: shared.map((p) => p.student._id) },
      })
        .select("mobile")
        .lean();
      const phones = new Map(mobiles.map((s) => [String(s._id), s.mobile]));
      response.peers = eligible.map((p) => {
        const c = byKey.get(key(e.group.token, p.group.token));
        return {
          id: p._id,
          token: p.group.token,
          name: p.student.fullName,
          stand: p.group.stand,
          status: c?.status || "None",
          incoming: c && String(c.receiver) === String(e.group.token),
          mobile: phones.get(String(p.student._id)),
        };
      });
      return response;
    }),
  );
  router.post(
    "/:id/contact",
    route("student", async (req, user) => {
      const e = await own(req.params.id, user);
      if (!ready(e) || String(e.group.token) !== req.body.mine)
        throw fail(409, "Refresh your travel group.");
      if (
        ![req.body.peer, req.body.token].every(
          (v) => typeof v === "string" && db.isObjectIdOrHexString(v),
        )
      )
        throw fail(400, "Select a matching student.");
      const p = await Exam.findOne({
        ...match(e),
        _id: req.body.peer,
        "group.token": req.body.token,
      }).lean();
      if (
        !ready(p) ||
        examKey(p.nameKey) !== examKey(e.nameKey) ||
        String(p.student) === String(user) ||
        !(await Student.exists({ _id: p.student, ...active }))
      )
        throw fail(409, "This match is no longer available.");
      const id = key(e.group.token, p.group.token),
        action = req.body.action;
      if (action === "request") {
        await Connection.updateOne(
          { _id: id },
          {
            $setOnInsert: {
              sender: e.group.token,
              receiver: p.group.token,
              status: "Pending",
            },
          },
          { upsert: true },
        );
        return { success: true };
      }
      if (action === "disconnect") {
        await Connection.deleteOne({
          _id: id,
          status: { $in: ["Accepted", "Pending"] },
        });
        return { success: true };
      }
      if (!["accept", "decline"].includes(action))
        throw fail(400, "Invalid decision.");
      const r = await Connection.updateOne(
        { _id: id, receiver: e.group.token, status: "Pending" },
        { $set: { status: action === "accept" ? "Accepted" : "Declined" } },
      );
      if (!r.matchedCount) throw fail(409, "Request already handled.");
      return { success: true };
    }),
  );
}
module.exports = { mount, groupSchema, Connection };

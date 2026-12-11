const { randomBytes, createHash } = require("node:crypto");
const router = require("express").Router();
const Student = require("../models/Student");
const { hashPassword } = require("../utils/auth");

const ttl = 15 * 60 * 1000;
const eligible = {
  role: "student",
  accountStatus: { $nin: ["inactive", "blocked"] },
};
const accepted =
  "If this email belongs to an eligible student account, a reset link will arrive shortly. Check your spam folder too.";
const invalid = "This reset link is invalid or has expired. Request a new one.";
const digest = (token) => createHash("sha256").update(token).digest("hex");

// Bound request volume, including unknown addresses. Per-account cooldown below is shared by all instances.
const traffic = new Map();
function limit(req, res, next) {
  res.set("Cache-Control", "no-store");
  const now = Date.now();
  for (const [key, bucket] of traffic)
    if (bucket.until <= now) traffic.delete(key);
  const key = req.path + ":" + req.ip;
  const bucket = traffic.get(key) || { until: now + 60000, count: 0 };
  if (bucket.count >= 30 || (!traffic.has(key) && traffic.size >= 10000))
    return res
      .set("Retry-After", "60")
      .status(429)
      .json({ message: "Too many attempts. Please wait a minute." });
  bucket.count++;
  traffic.set(key, bucket);
  next();
}
async function deliver(email, token) {
  const link = "https://newdrishtilibrary.live/reset-password#token=" + token;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.PASSWORD_RESET_FROM,
      to: [email],
      subject: "Reset your New Drishti Library password",
      text:
        "Open this link to choose a new student password. It expires in 15 minutes and works once.\n\n" +
        link +
        "\n\nIf you did not request this, you can ignore this email.",
    }),
  });
  if (!response.ok)
    throw Error("Mail provider returned HTTP " + response.status);
}

router.post("/forgot-password", limit, async (req, res, next) => {
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ message: "Enter a valid email address." });
  if (!process.env.RESEND_API_KEY || !process.env.PASSWORD_RESET_FROM)
    return res.status(503).json({
      message:
        "Password reset email is unavailable. Please contact library reception.",
    });
  const token = randomBytes(32).toString("hex");
  const hash = digest(token);
  const now = Date.now();
  try {
    const account = await Student.findOneAndUpdate(
      {
        ...eligible,
        email,
        $or: [
          { resetRequestedAt: { $exists: false } },
          { resetRequestedAt: { $lte: new Date(now - 60000) } },
        ],
      },
      {
        $set: {
          resetHash: hash,
          resetExpires: new Date(now + ttl),
          resetRequestedAt: new Date(now),
        },
      },
      { new: true, projection: { _id: 1, email: 1 } },
    );
    res.status(202).json({ message: accepted });
    if (account) {
      try {
        await deliver(account.email, token);
      } catch (err) {
        console.error("Student reset email delivery failed:", err.message);
        await Student.updateOne(
          { _id: account._id, resetHash: hash },
          { $unset: { resetHash: 1, resetExpires: 1 } },
        );
      }
    }
  } catch (err) {
    if (!res.headersSent) next(err);
    else console.error("Student reset cleanup failed.");
  }
});

router.post("/reset-password", limit, async (req, res, next) => {
  const { token, password } = req.body || {};
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
    return res.status(400).json({ message: invalid });
  if (
    typeof password !== "string" ||
    password.length < 6 ||
    Buffer.byteLength(password, "utf8") > 72
  )
    return res.status(400).json({
      message:
        "Use at least 6 characters and at most 72 bytes for your password.",
    });
  const match = { ...eligible, resetHash: digest(token) };
  try {
    if (
      !(await Student.exists({ ...match, resetExpires: { $gt: new Date() } }))
    )
      return res.status(400).json({ message: invalid });
    const hashed = await hashPassword(password);
    const result = await Student.updateOne(
      { ...match, resetExpires: { $gt: new Date() } },
      {
        $set: { password: hashed },
        $inc: { sessionVersion: 1 },
        $unset: { resetHash: 1, resetExpires: 1, resetRequestedAt: 1 },
      },
    );
    if (!result.modifiedCount)
      return res.status(400).json({ message: invalid });
    res.json({ message: "Password updated. Sign in with your new password." });
  } catch (err) {
    next(err);
  }
});
module.exports = router;

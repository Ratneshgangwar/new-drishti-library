
const express = require("express");

const {
  viewMyAadhaar,
  registerStudent,
  loginStudent,
  getStudentProfile,
  updateProfilePhoto,
} = require("../controllers/studentController");

const authMiddleware = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

const router = express.Router();
router.use(require("./passwordRecovery"));

// REGISTER STUDENT
router.post(
  "/register",
  upload.fields([
    { name: "photo", maxCount: 1 },
    { name: "aadhaarDocument", maxCount: 1 },
  ]),
  registerStudent
);

// LOGIN STUDENT
router.post("/login", loginStudent);

router.use(authMiddleware, (req, res, next) => {
  if (req.user.role !== "student") return res.status(403).json({ success: false, message: "Student account required." });
  next();
});

// GET STUDENT PROFILE
router.get(
  "/profile",
  getStudentProfile
);

router.get("/profile/card-photo", async (req, res, next) => {
  try {
    const Student = require("../models/Student");
    const { getR2SignedUrl } = require("../utils/r2Storage");
    const student = await Student.findById(req.user.id).select("photo studentId").lean();
    const key = student?.photo?.publicId;
    if (!key || !key.startsWith("students/" + student.studentId + "/photo/")) return res.sendStatus(404);
    const url = await getR2SignedUrl(key);
    if (!url) return res.sendStatus(404);
    const photo = await fetch(url, {signal: AbortSignal.timeout(12000), redirect: "error"});
    if (!photo.ok) return res.sendStatus(502);
    const type = photo.headers.get("content-type") || "";
    if (!/^image\/(jpeg|jpg|webp|png)$/i.test(type)) return res.sendStatus(415);
    res.set("Cache-Control","private, no-store").type(type).send(Buffer.from(await photo.arrayBuffer()));
  } catch (error) { next(error); }
});

router.get("/profile/aadhaar", viewMyAadhaar);

// UPDATE PROFILE PHOTO
router.put(
  "/profile/photo",
  upload.single("photo"),
  updateProfilePhoto
);

module.exports = router;

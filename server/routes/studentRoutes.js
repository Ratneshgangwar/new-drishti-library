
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

router.get("/profile/aadhaar", viewMyAadhaar);

// UPDATE PROFILE PHOTO
router.put(
  "/profile/photo",
  upload.single("photo"),
  updateProfilePhoto
);

module.exports = router;

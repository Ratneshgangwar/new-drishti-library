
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

// GET STUDENT PROFILE
router.get(
  "/profile",
  authMiddleware,
  getStudentProfile
);

router.get("/profile/aadhaar", authMiddleware, viewMyAadhaar);

// UPDATE PROFILE PHOTO
router.put(
  "/profile/photo",
  authMiddleware,
  upload.single("photo"),
  updateProfilePhoto
);

module.exports = router;

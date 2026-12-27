
const express = require("express");

const router = express.Router();

const {
  loginAdmin,
  getAdminProfile,
  getDashboardStats,
  getAllStudents,
  getStudentById,
  updateStudentStatus,
  verifyStudentAadhaar,
} = require("../controllers/adminController");

const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

/*
 * ADMIN LOGIN
 */
router.post("/login", loginAdmin);

/*
 * ADMIN PROTECTED ROUTES
 */
router.get(
  "/profile",
  authMiddleware,
  adminMiddleware,
  getAdminProfile,
);

router.get(
  "/dashboard",
  authMiddleware,
  adminMiddleware,
  getDashboardStats,
);

router.get(
  "/students",
  authMiddleware,
  adminMiddleware,
  getAllStudents,
);

router.get(
  "/students/:id",
  authMiddleware,
  adminMiddleware,
  getStudentById,
);

router.patch(
  "/students/:id/status",
  authMiddleware,
  adminMiddleware,
  updateStudentStatus,
);

router.patch(
  "/students/:id/aadhaar",
  authMiddleware,
  adminMiddleware,
  verifyStudentAadhaar,
);

const {replaceAadhaar,readAadhaarSide} = require("../controllers/adminAadhaar");
router.get("/students/:id/aadhaar/:side", authMiddleware, adminMiddleware, readAadhaarSide);
router.put("/students/:id/aadhaar/:side", authMiddleware, adminMiddleware,
  (req,res,next) => require("../middleware/uploadMiddleware").single("aadhaarDocument")(req,res,error => {
    if (error) return res.status(400).json({message:"Choose a JPG, PNG, WEBP or PDF up to 5 MB."});
    next();
  }), replaceAadhaar);

router.patch("/students/:id/personal-details", authMiddleware, adminMiddleware, require("../controllers/adminPersonalDetails"));

router.put("/students/:id/photo", authMiddleware, adminMiddleware,
  (req, res, next) => require("../middleware/uploadMiddleware").single("photo")(req, res, error => {
    if (error) return res.status(400).json({message: "Choose a JPG, PNG or WebP image up to 5 MB."});
    next();
  }), require("../controllers/adminStudentPhoto"));

module.exports = router;


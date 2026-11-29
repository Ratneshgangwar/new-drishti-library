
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

module.exports = router;

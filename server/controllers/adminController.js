const {aadhaarUrl} = require("../utils/aadhaar");
const { Queue } = require("../memberServices/models");
const { setShift } = require("../attendance/store");
const mongoose = require("mongoose");
const Student = require("../models/Student");
const Seat = require("../models/Seat");
const SeatRequest = require("../models/SeatRequest");

const { comparePassword, generateToken } = require("../utils/auth");

const { getR2SignedUrl, isR2Key } = require("../utils/r2Storage");

const statuses = ["pending", "active", "blocked", "inactive"];
const seatFields = "seatNumber seatType status section floor";

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function validId(id) {
  return (
    typeof id === "string" &&
    /^[0-9a-f]{24}$/i.test(id) &&
    mongoose.Types.ObjectId.isValid(id)
  );
}

function serverError(res, error, message) {
  console.error(message, error.name, error.code);
  return fail(res, 500, message);
}

async function fileUrl(file) {
  if (isR2Key(file?.publicId)) {
    return getR2SignedUrl(file.publicId);
  }

  return file?.url || "";
}

async function summary(student) {
  return {
    ...student,
    photo: {
      url: await fileUrl(student.photo),
      publicId: "",
    },
    aadhaarDocument: {
      verified: Boolean(student.aadhaarDocument?.verified),
    },
  };
}

// ADMIN LOGIN
async function loginAdmin(req, res) {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return fail(res, 400, "Email and password are required.");
    }

    const admin = await Student.findOne({
      email: email.trim().toLowerCase(),
      role: "admin",
    }).select("+password");

    if (
      !admin?.password ||
      !(await comparePassword(password, admin.password))
    ) {
      return fail(res, 401, "Invalid admin email or password.");
    }

    if (["blocked", "inactive"].includes(admin.accountStatus)) {
      return fail(res, 403, "Admin account is " + admin.accountStatus + ".");
    }

    admin.lastLogin = new Date();
    await admin.save();

    return res.json({
      success: true,
      message: "Admin login successful.",
      token: generateToken(admin),
      admin: {
        _id: admin._id,
        studentId: admin.studentId,
        fullName: admin.fullName,
        mobile: admin.mobile,
        email: admin.email,
        role: admin.role,
        accountStatus: admin.accountStatus,
        lastLogin: admin.lastLogin,
      },
    });
  } catch (error) {
    return serverError(res, error, "Server error during admin login.");
  }
}

// ADMIN PROFILE
async function getAdminProfile(req, res) {
  try {
    const admin = await Student.findOne({
      _id: req.user.id,
      role: "admin",
    })
      .select("-password")
      .lean();

    if (!admin) {
      return fail(res, 404, "Admin not found.");
    }

    return res.json({
      success: true,
      admin: await summary(admin),
    });
  } catch (error) {
    return serverError(res, error, "Unable to fetch admin profile.");
  }
}

async function statusCounts(model, base, field, values) {
  const [total, ...counts] = await Promise.all([
    model.countDocuments(base),
    ...values.map((value) => model.countDocuments({ ...base, [field]: value })),
  ]);

  const result = { total };

  values.forEach((value, index) => {
    result[value.toLowerCase()] = counts[index];
  });

  return result;
}

// DASHBOARD STATS
async function getDashboardStats(req, res) {
  try {
    const [students, seats, seatRequests, recent, recentSeatRequests] =
      await Promise.all([
        statusCounts(Student, { role: "student" }, "accountStatus", statuses),

        statusCounts(Seat, {}, "status", [
          "AVAILABLE",
          "OCCUPIED",
          "RESERVED",
          "BLOCKED",
        ]),

        statusCounts(SeatRequest, {}, "status", [
          "PENDING",
          "APPROVED",
          "REJECTED",
          "CANCELLED",
        ]),

        Student.find({ role: "student" })
          .select("-password")
          .populate("seat", "seatNumber seatType status")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),

        SeatRequest.find()
          .populate("student", "studentId fullName email mobile accountStatus")
          .populate("seat", "seatNumber seatType status")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
      ]);

    return res.json({
      success: true,
      students,
      seats,
      seatRequests,
      recentStudents: await Promise.all(recent.map(summary)),
      recentSeatRequests,
    });
  } catch (error) {
    return serverError(
      res,
      error,
      "Server error while fetching dashboard statistics.",
    );
  }
}

// GET ALL STUDENTS
async function getAllStudents(req, res) {
  try {
    const { status, search } = req.query;
    const filter = { role: "student" };

    if (typeof status === "string" && statuses.includes(status.toLowerCase())) {
      filter.accountStatus = status.toLowerCase();
    }

    if (typeof search === "string" && search.trim()) {
      const literal = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = ["fullName", "studentId", "email", "mobile"].map(
        (field) => ({
          [field]: { $regex: literal, $options: "i" },
        }),
      );
    }

    const rows = await Student.find(filter)
      .select("-password")
      .populate("seat", seatFields)
      .sort({ createdAt: -1 })
      .lean();

    const students = await Promise.all(rows.map(summary));

    return res.json({
      success: true,
      count: students.length,
      students,
    });
  } catch (error) {
    return serverError(res, error, "Server error while fetching students.");
  }
}

// GET SINGLE STUDENT — ADMIN DETAIL VIEW
async function getStudentById(req, res) {
  try {
    const { id } = req.params;

    if (!validId(id)) {
      return fail(res, 400, "Invalid student ID.");
    }

    const student = await Student.findOne({
      _id: id,
      role: "student",
    })
      .select("+aadhaarBackKey -password")
      .populate("seat", seatFields + " blockedReason reservedFor notes")
      .lean();

    if (!student) {
      return fail(res, 404, "Student not found.");
    }

    const [view, frontUrl, backUrl, seatRequests] = await Promise.all([
      summary(student),
      aadhaarUrl(student.aadhaarDocument, student.aadhaarBackKey, "front"),
      aadhaarUrl(student.aadhaarDocument, student.aadhaarBackKey, "back"),
      SeatRequest.find({ student: student._id })
        .populate("seat", seatFields)
        .populate("reviewedBy", "studentId fullName email")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    delete view.aadhaarBackKey;
    view.aadhaarDocument.backUrl = backUrl;
    view.aadhaarDocument.url = frontUrl;
    view.feePeriods = await require("../memberServices/ledger").ledger({student:student._id});
    const fees = require("../memberServices/billing").feeAccount(student, view.feePeriods, require("../attendance/calendar").dateAt(Date.now()));
    view.feeCycle = fees.cycle;
    view.feePeriods = fees.periods;
    view.feeReceipts = await require("../memberServices/models").Receipt.find({student:student._id,voidedAt:null}).sort({createdAt:-1}).lean();
    view.seat = student.seat || null;

    res.set("Cache-Control", "private, no-store");

    return res.json({
      success: true,
      student: view,
      seatRequests,
    });
  } catch (error) {
    return serverError(res, error, "Server error while fetching student.");
  }
}

// UPDATE STUDENT STATUS
async function updateStudentStatus(req, res) {
  try {
    const { id } = req.params;
    const { accountStatus } = req.body;

    if (!validId(id)) return fail(res, 400, "Invalid student ID.");
    if (!statuses.includes(accountStatus)) {
      return fail(res, 400, "Invalid account status.");
    }

    const student = await mongoose.connection.transaction(async session => {
      const record = await Student.findOne({
        _id: id,
        role: "student",
      }).session(session);

      if (!record) return null;

      if (accountStatus !== "active") {
        const references = [
          { student: record._id },
          { "allocations.student": record._id },
        ];

        if (record.seat) references.push({ _id: record.seat });

        const seats = await Seat.find({ $or: references }).session(session);

        for (const seat of seats) {
          const remaining = (seat.allocations || []).filter(
            entry => !record._id.equals(entry.student)
          );

          const legacyStudent = record._id.equals(seat.student)
            ? null
            : seat.student;

          let status = seat.status;
          if (status === "AVAILABLE" || status === "OCCUPIED") {
            status = legacyStudent || remaining.length ? "OCCUPIED" : "AVAILABLE";
          }

          await Seat.updateOne(
            { _id: seat._id },
            { $set: { student: legacyStudent, allocations: remaining, status } },
            { session }
          );
        }

        await setShift(record._id, null, session);
      await Queue.deleteOne({student: record._id}, {session});
        record.seat = null;
      }

      record.accountStatus = accountStatus;
      record.increment();
      await record.save({ session, validateModifiedOnly: true });

      const result = record.toObject();
      delete result.password;
      return result;
    });

    if (!student) return fail(res, 404, "Student not found.");

    return res.json({
      success: true,
      message: "Student status updated successfully.",
      student: await summary(student),
    });
  } catch (error) {
    return serverError(res, error, "Unable to update student status.");
  }
}

// VERIFY AADHAAR DOCUMENT
async function verifyStudentAadhaar(req, res) {
  try {
    const { id } = req.params;
    const { verified } = req.body;

    if (!validId(id)) {
      return fail(res, 400, "Invalid student ID.");
    }

    if (typeof verified !== "boolean") {
      return fail(res, 400, "verified must be true or false.");
    }

    const student = await Student.findOne({
      _id: id,
      role: "student",
    });

    if (!student) {
      return fail(res, 404, "Student not found.");
    }

    if (
      !student.aadhaarDocument?.url &&
      !isR2Key(student.aadhaarDocument?.publicId)
    ) {
      return fail(res, 400, "Student has not uploaded an Aadhaar document.");
    }

    student.aadhaarDocument.verified = verified;
    await student.save();

    return res.json({
      success: true,
      message: verified
        ? "Aadhaar verified successfully."
        : "Aadhaar verification removed.",
      student: {
        id: student._id,
        studentId: student.studentId,
        fullName: student.fullName,
        aadhaarDocument: { verified },
      },
    });
  } catch (error) {
    return serverError(
      res,
      error,
      "Server error while updating Aadhaar verification.",
    );
  }
}

module.exports = {
  loginAdmin,
  getAdminProfile,
  getDashboardStats,
  getAllStudents,
  getStudentById,
  updateStudentStatus,
  verifyStudentAadhaar,
};

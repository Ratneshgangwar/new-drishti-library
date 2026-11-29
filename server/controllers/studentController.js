const mongoose = require("mongoose");
const Student = require("../models/Student");
const Seat = require("../models/Seat");

const {
  hashPassword,
  comparePassword,
  generateToken,
} = require("../utils/auth");

const {
  uploadToR2,
  getR2SignedUrl,
  deleteR2Object,
  isR2Key,
} = require("../utils/r2Storage");

const Counter =
  mongoose.models.StudentIdCounter ||
  mongoose.model(
    "StudentIdCounter",
    new mongoose.Schema({
      _id: String,
      value: Number,
    }),
  );

async function nextStudentId() {
  const filter = { _id: "studentId" };

  let counter = await Counter.findOneAndUpdate(
    filter,
    { $inc: { value: 1 } },
    { new: true },
  );

  if (!counter) {
    // Initialize from the highest existing LIB number on first use.
    const [last] = await Student.aggregate([
      { $match: { studentId: /^LIB[0-9]+$/ } },
      {
        $project: {
          number: {
            $toLong: {
              $substrBytes: [
                "$studentId",
                3,
                { $subtract: [{ $strLenBytes: "$studentId" }, 3] },
              ],
            },
          },
        },
      },
      { $sort: { number: -1 } },
      { $limit: 1 },
    ]);

    try {
      await Counter.updateOne(
        filter,
        { $setOnInsert: { value: Number(last?.number || 0) } },
        { upsert: true },
      );
    } catch (error) {
      // Another registration may have initialized the counter first.
      if (error.code !== 11000) throw error;
    }

    counter = await Counter.findOneAndUpdate(
      filter,
      { $inc: { value: 1 } },
      { new: true },
    );
  }

  return "LIB" + String(counter.value).padStart(5, "0");
}

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

async function photoResponse(photo) {
  let url = photo?.url || "";

  if (isR2Key(photo?.publicId)) {
    try {
      url = await getR2SignedUrl(photo.publicId);
    } catch (error) {
      console.error("Photo signing failed", error.name);
    }
  }

  return { url, publicId: "" };
}

async function studentSummary(student) {
  return {
    id: student._id,
    studentId: student.studentId,
    fullName: student.fullName,
    email: student.email,
    mobile: student.mobile,
    fatherName: student.fatherName,
    motherName: student.motherName,
    address: student.address,
    course: student.course,
    preferredShift: student.preferredShift,
    photo: await photoResponse(student.photo),
    aadhaarDocument: {
      url: "",
      verified: Boolean(student.aadhaarDocument?.verified),
    },
    role: student.role,
    accountStatus: student.accountStatus,
  };
}

async function removeObject(key) {
  if (!isR2Key(key)) return;

  try {
    await deleteR2Object(key);
  } catch (error) {
    console.error("R2 cleanup failed", error.name, error.$metadata?.requestId);
  }
}

function definiteWriteRejection(error) {
  return (
    error.code === 11000 ||
    error.code === 121 ||
    error.name === "ValidationError"
  );
}

// REGISTER STUDENT
async function registerStudent(req, res) {
  let photoKey;
  let aadhaarKey;
  let writeAttempted = false;
  let saved = false;

  try {
    const { password, preferredShift } = req.body;
    if (!require("../models/Seat").studyShifts.valid(preferredShift)) {
      return fail(res, 400, "Choose a study timing before registering.");
    }
    const fullName = clean(req.body.fullName);
    const mobile = clean(req.body.mobile);
    const email = clean(req.body.email).toLowerCase();
    const fatherName = clean(req.body.fatherName);
    const address = clean(req.body.address);

    const photo = req.files?.photo?.[0];
    const aadhaar = req.files?.aadhaarDocument?.[0];

    if (
      !fullName ||
      !mobile ||
      !email ||
      typeof password !== "string" ||
      !fatherName ||
      !address
    ) {
      return fail(res, 400, "Please fill all required fields.");
    }

    if (!photo || !aadhaar) {
      return fail(res, 400, "Profile photo and Aadhaar document are required.");
    }

    if (password.length < 6) {
      return fail(res, 400, "Password must be at least 6 characters.");
    }

    if (!/^[0-9]{10}$/.test(mobile)) {
      return fail(res, 400, "Mobile number must contain exactly 10 digits.");
    }

    if (!photo.buffer?.length || !aadhaar.buffer?.length) {
      return fail(
        res,
        400,
        "Upload non-empty files using the memory upload middleware.",
      );
    }

    const exists = await Student.exists({
      $or: [{ email }, { mobile }],
    });

    if (exists) {
      return fail(
        res,
        409,
        "Student with this email or mobile already exists.",
      );
    }

    const hashedPassword = await hashPassword(password);
    const studentId = await nextStudentId();

    photoKey = await uploadToR2(photo, studentId, "photo");
    aadhaarKey = await uploadToR2(aadhaar, studentId, "aadhaar");

    writeAttempted = true;

    const student = await Student.create({
      studentId,
      fullName,
      mobile,
      email,
      password: hashedPassword,
      fatherName,
      motherName: clean(req.body.motherName),
      address,
      course: clean(req.body.course),
      preferredShift,
      photo: {
        url: "",
        publicId: photoKey,
      },
      aadhaarDocument: {
        url: "",
        publicId: aadhaarKey,
        verified: false,
      },
      role: "student",
      accountStatus: "pending",
    });

    saved = true;

    return res.status(201).json({
      success: true,
      message: "Student registered successfully.",
      token: generateToken(student),
      student: await studentSummary(student),
    });
  } catch (error) {
    // A timeout can happen after MongoDB commits. Keep files in that case.
    if (!saved && (!writeAttempted || definiteWriteRejection(error))) {
      await Promise.all([removeObject(photoKey), removeObject(aadhaarKey)]);
    }

    console.error(
      "Registration failed",
      error.name,
      error.code,
      error.$metadata?.requestId,
    );

    if (error.code === 11000) {
      return fail(res, 409, "A student with this information already exists.");
    }

    return fail(res, 500, "Server error during registration.");
  }
}

// LOGIN STUDENT
async function loginStudent(req, res) {
  try {
    const email = clean(req.body.email).toLowerCase();
    const { password } = req.body;

    if (!email || typeof password !== "string" || !password) {
      return fail(res, 400, "Email and password are required.");
    }

    const student = await Student.findOne({
      email,
      role: "student",
    }).select("+password");

    if (
      !student?.password ||
      !(await comparePassword(password, student.password))
    ) {
      return fail(res, 401, "Invalid email or password.");
    }

    if (["blocked", "inactive"].includes(student.accountStatus)) {
      return fail(
        res,
        403,
        "Your account is not active. Contact the administrator.",
      );
    }

    student.lastLogin = new Date();
    await student.save();

    const summary = await studentSummary(student);
    delete summary.id;

    return res.json({
      success: true,
      message: "Login successful.",
      token: generateToken(student),
      student: {
        ...summary,
        _id: student._id,
        seat: student.seat || null,
        membership: student.membership || null,
        lastLogin: student.lastLogin,
        createdAt: student.createdAt,
        updatedAt: student.updatedAt,
      },
    });
  } catch (error) {
    console.error("Student login failed", error.name);
    return fail(res, 500, "Unable to login student.");
  }
}

// GET CURRENT STUDENT PROFILE
async function getStudentProfile(req, res) {
  try {
    const student = await Student.findById(req.user.id)
      .select("-password")
      .lean();

    if (!student) {
      return fail(res, 404, "Student not found.");
    }

    const fields =
      "seatNumber seatType status section floor blockedReason reservedFor notes";

    let seat = student.seat
      ? await Seat.findById(student.seat).select(fields).lean()
      : null;

    if (!seat) {
      seat = await Seat.findOne({
        student: student._id,
        status: "OCCUPIED",
      })
        .select(fields)
        .lean();
    }

    if (!seat) {
      seat = await Seat.findOne({ student: student._id }).select(fields).lean();
    }

    if (seat && String(student.seat) !== String(seat._id)) {
      await Student.updateOne(
        { _id: student._id, seat: student.seat ?? null },
        { $set: { seat: seat._id } },
      );
    }

    return res.json({
      success: true,
      student: {
        ...student,
        seat: seat || null,
        photo: await photoResponse(student.photo),
        aadhaarDocument: {
          url: "",
          verified: Boolean(student.aadhaarDocument?.verified),
        },
      },
    });
  } catch (error) {
    console.error("Profile lookup failed", error.name);
    return fail(res, 500, "Unable to fetch student profile.");
  }
}

// CHANGE PROFILE PHOTO
async function updateProfilePhoto(req, res) {
  let newKey;
  let writeCompleted = false;

  try {
    if (!req.file?.buffer?.length) {
      return fail(res, 400, "Please select a non-empty profile photo.");
    }

    const student = await Student.findById(req.user.id).lean();

    if (!student) {
      return fail(res, 404, "Student not found.");
    }

    newKey = await uploadToR2(req.file, student.studentId, "photo");
    const photo = { url: "", publicId: newKey };

    // Get the photo this write actually replaced, including concurrent updates.
    const previous = await Student.findOneAndUpdate(
      { _id: student._id },
      { $set: { photo } },
      { new: false, runValidators: true },
    ).lean();

    writeCompleted = true;

    if (!previous) {
      await removeObject(newKey);
      return fail(res, 404, "Student not found.");
    }

    if (previous.photo?.publicId !== newKey) {
      await removeObject(previous.photo?.publicId);
    }

    return res.json({
      success: true,
      message: "Profile photo updated successfully.",
      student: await studentSummary({ ...previous, photo }),
    });
  } catch (error) {
    if (!writeCompleted && definiteWriteRejection(error)) {
      await removeObject(newKey);
    }

    console.error("Profile photo update failed", error.name, error.code);
    return fail(res, 500, "Unable to update profile photo.");
  }
}

module.exports = {
  registerStudent,
  loginStudent,
  getStudentProfile,
  updateProfilePhoto,
};

const mongoose = require("mongoose");
const Student = require("../models/Student");
const Seat = require("../models/Seat");
const {aadhaarStatus,aadhaarUrl} = require("../utils/aadhaar");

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
    // On first use, continue from the highest existing LIB number.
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

// Compare timing labels consistently, then store the label from Seat.js.
function timingKey(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, " ")
    .replace(/\s*[-–—]\s*/g, "-");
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

  return { url, publicId: "", uploaded: Boolean(photo?.url || photo?.publicId) };
}

async function viewMyAadhaar(req, res) {
  res.set("Cache-Control", "private, no-store");
  const side = req.query?.side ?? "front";
  if (side !== "front" && side !== "back") return fail(res, 400, "Choose front or back.");
  try {
    const student = await Student.findOne({ _id: req.user.id, role: "student" })
      .select("aadhaarDocument accountStatus +aadhaarBackKey").lean();
    if (!student || ["blocked", "inactive"].includes(student.accountStatus))
      return fail(res, 403, "Student access unavailable.");
    const doc = student.aadhaarDocument;
    const status = aadhaarStatus(doc, student.aadhaarBackKey);
    if (!(side === "front" ? status.frontUploaded : status.backUploaded)) return fail(res, 404, "Document unavailable.");
    if (!status.verified) return fail(res, 403, "Aadhaar verification is pending.");
    const url = await aadhaarUrl(doc, student.aadhaarBackKey, side);
    return res.json({ url });
  } catch {
    return fail(res, 503, "Unable to open your document. Please retry.");
  }
}

async function studentSummary(student) {
  return {
    id: student._id,
    studentId: student.studentId,
    fullName: student.fullName,
    email: student.email,
    mobile: student.mobile,
    joiningDate:student.joiningDate, parentMobile:student.parentMobile,
    fatherName: student.fatherName,
    motherName: student.motherName,
    address: student.address,
    course: student.course,
    preferredShift: student.preferredShift,
    photo: await photoResponse(student.photo),
    aadhaarDocument: aadhaarStatus(student.aadhaarDocument, student.aadhaarBackKey),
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
const registrationFees = {
  "8 AM – 2 PM": 400,
  "2 PM – 8 PM": 400,
  "8 AM – 8 PM": 700,
  "8 PM – 8 AM": 700,
  "24 Hours": 1200
};

async function registerStudent(req, res) {
  let photoKey;
  let aadhaarKey;
  let writeAttempted = false;
  let saved = false;

  try {
    const body = req.body || {};
    const { password } = body;
    const submittedShift = body.preferredShift;

    if (
      submittedShift == null ||
      (typeof submittedShift === "string" && !submittedShift.trim())
    ) {
      return fail(
        res,
        400,
        "Registration request is missing preferredShift. Please select your daily study timing.",
      );
    }

    if (typeof submittedShift !== "string") {
      return fail(res, 400, "Please select exactly one daily study timing.");
    }

    const selectedKey = timingKey(submittedShift);
    const preferredShift = Seat.studyShifts.shifts.find(
      (shift) => timingKey(shift) === selectedKey,
    );

    if (!preferredShift) {
      return fail(
        res,
        400,
        "Selected study timing is not supported. Please choose a listed timing.",
      );
    }

    const fullName = clean(body.fullName);
    const phoneDigits = value => clean(value).replace(/[ ()-]/g, "").replace(/^(?:\+91|91)(?=\d{10}$)/, "");
    const mobile = phoneDigits(body.mobile);
    const email = clean(body.email).toLowerCase();
    const fatherName = clean(body.fatherName);
    const joiningDate = clean(body.joiningDate);
    const parentMobile = phoneDigits(body.parentMobile);
    if (mobile && mobile === parentMobile) return fail(res, 400, "Use a different phone number for your parent or guardian.");
    const {monthDays,dateAt} = require("../attendance/calendar");
    if (!monthDays(joiningDate.slice(0,7)).includes(joiningDate) || joiningDate > dateAt(Date.now()))
      return fail(res, 400, "Enter a valid joining date up to today.");
    if (!/^\d{10}$/.test(parentMobile)) return fail(res, 400, "Enter a 10-digit parent or guardian contact number.");
    const address = clean(body.address);

    const photo = req.files?.photo?.[0];
    const aadhaar = req.files?.aadhaarDocument?.[0];

    if (
      !fullName ||
      !mobile ||
      !email ||
      typeof password !== "string" ||
      !password ||
      !fatherName || !clean(body.motherName) || !clean(body.course) ||
      !address
    ) {
      return fail(res, 400, "Please fill all required fields.");
    }

    if (!photo || !aadhaar) {
      return fail(res, 400, "Profile photo and Aadhaar document are required.");
    }

    if (password.length < 6) {
      return fail(res, 400, "Password must contain at least 6 characters.");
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
      joiningDate, parentMobile,
      monthlyFeePaise: registrationFees[preferredShift] * 100,
      fullFeeBeforeSeat: true,
      motherName: clean(body.motherName),
      address,
      course: clean(body.course),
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
    // A timeout may occur after MongoDB has committed the student record.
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
    }).select("+password +aadhaarBackKey");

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
      .select("-password +aadhaarBackKey")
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

    const feePeriods = await require("../memberServices/ledger").ledger({student:student._id});
    const account = require("../memberServices/billing").feeAccount(student, feePeriods, require("../attendance/calendar").dateAt(Date.now()));
    const {aadhaarBackKey, ...profile} = student;
    return res.json({
      success: true,
      student: {
        ...profile,
        feePeriods:account.periods, feeCycle:account.cycle,
        seat: seat || null,
        photo: await photoResponse(student.photo),
        aadhaarDocument: aadhaarStatus(student.aadhaarDocument, aadhaarBackKey),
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

    const lockedMessage = "Your profile photo has already been uploaded.";
    if (student.photo?.url || student.photo?.publicId) return fail(res, 409, lockedMessage);

    newKey = await uploadToR2(req.file, student.studentId, "photo");
    const photo = { url: "", publicId: newKey };

    // Two simultaneous first uploads must not replace one another.
    const previous = await Student.findOneAndUpdate(
      { _id: student._id, "photo.url": { $in: [null, ""] }, "photo.publicId": { $in: [null, ""] } },
      { $set: { photo } },
      { new: false, runValidators: true },
    ).select("+aadhaarBackKey").lean();

    writeCompleted = true;

    if (!previous) {
      await removeObject(newKey);
      return fail(res, 409, lockedMessage);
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
  viewMyAadhaar,
  registerStudent,
  loginStudent,
  getStudentProfile,
  updateProfilePhoto,
};

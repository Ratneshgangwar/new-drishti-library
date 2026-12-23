const { setShift } = require("../attendance/store");
const mongoose = require("mongoose");
const Seat = require("../models/Seat");
const Student = require("../models/Student");
const SeatRequest = require("../models/SeatRequest");
const { shifts, valid, available, problem } =
  require("../models/Seat").studyShifts;

function endpoint(action) {
  return async (req, res) => {
    try {
      res.json({ success: true, ...(await action(req)) });
    } catch (err) {
      const status = err.status || (err.name === "CastError" ? 400 : 500);
      if (status === 500) console.error("Seat operation failed", err);
      res
        .status(status)
        .json({
          success: false,
          message: status === 500 ? "Seat operation failed" : err.message,
        });
    }
  };
}

function list(filter = {}, onlyAvailable = false, roster = false) {
  return endpoint(async (req) => {
    const { shift } = req.query;
    if (shift !== undefined && !valid(shift))
      throw problem(400, "Invalid timing");
    let query = Seat.find(filter).sort({ seatType: 1, seatNumber: 1 });
    if (roster) {
      query = query.populate({
        path: "student allocations.student",
        select: "studentId fullName",
        transform: (record, originalId) =>
          record || (originalId ? { _id: originalId } : null),
      });
    }
    let seats = (await query.lean()).map((seat) => {
      if (roster) return seat;
      const { allocations, student, ...view } = seat;
      view.availableShifts = shifts.filter((time) => available(seat, time));
      if (shift && ["OCCUPIED", "AVAILABLE"].includes(seat.status)) {
        view.status = available(seat, shift) ? "AVAILABLE" : "OCCUPIED";
      }
      return view;
    });
    if (onlyAvailable)
      seats = seats.filter((seat) => seat.status === "AVAILABLE");
    return { count: seats.length, seats };
  });
}

const getAvailabilitySummary = endpoint(async () => {
  const seats = await Seat.find().select("status student allocations.shift -_id").lean();
  return { shifts: shifts.map(shift => ({
    shift, count: seats.filter(seat => available(seat, shift)).length
  })) };
});

const getAllSeats = list();
const getAvailableSeats = list({}, true);
const getSpecialSeats = list({ seatType: "SPECIAL" });
const getRoster = list({}, false, true);
const getSeatById = endpoint(async (req) => {
  const seat = await Seat.findById(req.params.id).select(
    "-allocations -student",
  );
  if (!seat) throw problem(404, "Seat not found");
  return { seat };
});

function idOf(value) {
  return String(value?._id || value);
}
function release(seat, studentId) {
  if (seat.student && idOf(seat.student) === idOf(studentId))
    seat.student = null;
  else {
    const index = seat.allocations.findIndex(
      (a) => idOf(a.student) === idOf(studentId),
    );
    if (index < 0) throw problem(409, "This student no longer holds that seat");
    seat.allocations.splice(index, 1);
  }
  seat.status =
    seat.student || seat.allocations.length ? "OCCUPIED" : "AVAILABLE";
}

// DRISHTI: exact daily allocation release
const vacateSeat = endpoint(req => mongoose.connection.transaction(async session => {
  const seat = await Seat.findById(req.params.id).session(session);

  if (!seat) throw problem(404, "Seat not found");
  if (seat.status !== "OCCUPIED") {
    throw problem(409, "Seat is no longer occupied. Refresh the roster.");
  }

  const body = req.body || {};
  const sameId = (a, b) => String(a ?? "") === String(b ?? "");
  const entries = Array.from(seat.allocations || []);
  let remaining = entries;
  let legacyStudent = seat.student || null;
  let releasedId = null;

  if (body.shift !== undefined) {
    if (!valid(body.shift) || body.studentId === undefined) {
      throw problem(400, "Select a daily allocation to vacate.");
    }

    const matches = entries.filter(entry => entry.shift === body.shift);

    if (matches.length !== 1 || !sameId(matches[0].student, body.studentId)) {
      throw problem(409, "This allocation changed. Refresh and choose it again.");
    }

    releasedId = matches[0].student || null;
    remaining = entries.filter(entry => entry !== matches[0]);
  } else {
    // Also support the original Vacate Seat button.
    releasedId = body.studentId || legacyStudent;
    if (!releasedId) throw problem(400, "Choose the allocation to vacate.");

    if (sameId(legacyStudent, releasedId)) {
      legacyStudent = null;
    } else {
      const matches = entries.filter(entry => sameId(entry.student, releasedId));
      if (matches.length !== 1) {
        throw problem(409, "Choose the specific shift in Daily Allocations.");
      }
      remaining = entries.filter(entry => entry !== matches[0]);
    }
  }

  const status = legacyStudent || remaining.length ? "OCCUPIED" : "AVAILABLE";

  const updated = await Seat.findByIdAndUpdate(
    seat._id,
    { $set: { student: legacyStudent, allocations: remaining, status } },
    { new: true, session }
  );

  const stillOnSeat = releasedId && (
    sameId(legacyStudent, releasedId) ||
    remaining.some(entry => sameId(entry.student, releasedId))
  );

  if (releasedId && !stillOnSeat) {
    const detached = await Student.updateOne(
      { _id: releasedId, seat: seat._id },
      { $set: { seat: null } },
      { session }
    );
    if (detached.matchedCount) await setShift(releasedId, null, session);
  }

  return {
    seat: updated,
    studentId: releasedId,
    message: body.shift
      ? "Released " + body.shift + " on seat " + seat.seatNumber
      : "Seat allocation released",
  };
}));

const { Queue } = require("../memberServices/models");
async function allocate({studentId, seatId, shift}, reviewer, session, {allowUnpaid = false} = {}) {
    if (!valid(shift)) throw problem(400, "Choose a valid daily timing");
    const student = await Student.findOne({
      _id: studentId,
      role: "student",
    }).session(session);
    if (!student) throw problem(404, "Student not found");
    if (student.seat)
      throw problem(409, "Vacate the existing allocation before changing it");
    if (["blocked", "inactive"].includes(student.accountStatus))
      throw problem(409, "Account is blocked or inactive");
    // A known timing must be used for allocation. Change it explicitly first.
    if (seatId && student.preferredShift && student.preferredShift !== shift)
      throw problem(409, "Save the new daily timing first");
    if (!seatId) {
      if (
        await SeatRequest.exists({
          student: student._id,
          status: "PENDING",
          shift: { $nin: [shift, null] },
        }).session(session)
      )
        throw problem(
          409,
          "Resolve the pending request for the previous timing first",
        );
      student.preferredShift = shift;
      await student.save({ session });
      await Queue.deleteOne({student: student._id, shift: {$ne:shift}}, {session});
      return { message: "Daily timing saved", shift };
    }
    if (!allowUnpaid) await require("../memberServices/payments").requireSeatPayment(student, session);
    const seat = await Seat.findById(seatId).session(session);
    if (!seat || !available(seat, shift))
      throw problem(409, "Seat is no longer available for this timing");
    seat.allocations.push({ student: student._id, shift });
    seat.status = "OCCUPIED";
    student.seat = seat._id;
    student.preferredShift = shift;
    await seat.save({ session });
    await student.save({ session });
    await setShift(student._id, shift, session);
    await Queue.deleteOne({student: student._id}, {session});
    const review = {
      status: "APPROVED",
      shift,
      reviewedBy: reviewer,
      reviewedAt: new Date(),
      adminRemark: "Allocated by admin",
    };
    const matched = await SeatRequest.findOneAndUpdate(
      {
        student: student._id,
        seat: seat._id,
        status: "PENDING",
        shift: { $in: [shift, null] },
      },
      { $set: review },
      { session },
    );
    if (!matched)
      await SeatRequest.create(
        [{ student: student._id, seat: seat._id, ...review }],
        { session },
      );
    await SeatRequest.updateMany(
      { student: student._id, status: "PENDING" },
      {
        $set: {
          status: "CANCELLED",
          reviewedBy: reviewer,
          reviewedAt: new Date(),
          adminRemark: "Superseded by admin allocation",
        },
      },
      { session },
    );
    return {
      allocatedStudentId: student._id,
      message: "Seat " + seat.seatNumber + " allocated for " + shift,
      shift,
    };
}
const assignDailySeat = endpoint(req => mongoose.connection.transaction(session => allocate(req.body, req.user.id, session, {allowUnpaid: req.user.role === "admin"})));

const changeStudentSeat = endpoint((req) =>
  mongoose.connection.transaction(async (session) => {
    const { studentId, newSeatId } = req.body;
    const student = await Student.findById(studentId).session(session);
    if (!student?.seat) throw problem(400, "Student has no allocated seat");
    if (idOf(student.seat) === newSeatId)
      throw problem(400, "Choose a different seat");
    const oldSeat = await Seat.findById(student.seat).session(session);
    const newSeat = await Seat.findById(newSeatId).session(session);
    if (!oldSeat || !newSeat) throw problem(404, "Seat not found");
    const entry = oldSeat.allocations.find(
      (a) => idOf(a.student) === studentId,
    );
    if (entry) {
      if (!available(newSeat, entry.shift))
        throw problem(409, "Timing unavailable on new seat");
      newSeat.allocations.push({ student: student._id, shift: entry.shift });
    } else {
      if (
        idOf(oldSeat.student) !== studentId ||
        newSeat.status !== "AVAILABLE" ||
        newSeat.allocations.length ||
        newSeat.student
      )
        throw problem(409, "Legacy allocation requires a completely free seat");
      newSeat.student = student._id;
    }
    release(oldSeat, studentId);
    newSeat.status = "OCCUPIED";
    student.seat = newSeat._id;
    await oldSeat.save({ session });
    await newSeat.save({ session });
    await student.save({ session });
    return {
      oldSeat,
      newSeat,
      student: {
        id: student._id,
        fullName: student.fullName,
        studentId: student.studentId,
      },
      message: "Seat changed",
    };
  }),
);

const setLegacyShift = endpoint((req) =>
  mongoose.connection.transaction(async (session) => {
    const { shift, studentId } = req.body;
    if (!valid(shift)) throw problem(400, "Select a valid timing");
    const seat = await Seat.findOne({
      _id: req.params.id,
      status: "OCCUPIED",
      student: studentId,
    }).session(session);
    if (!studentId || !seat?.student || seat.allocations.length)
      throw problem(409, "Legacy allocation changed");
    const student = await Student.findOne({
      _id: studentId,
      seat: seat._id,
    }).session(session);
    if (!student) throw problem(409, "Student allocation does not match");
    seat.allocations.push({ student: student._id, shift });
    seat.student = null;
    student.preferredShift = shift;
    await seat.save({ session });
    await student.save({ session });
    await setShift(student._id, shift, session);
    return { seat, message: "Daily timing assigned" };
  }),
);

function transition(from, to, fields) {
  return endpoint(async (req) => {
    const seat = await Seat.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: from },
        student: null,
        "allocations.0": { $exists: false },
      },
      { $set: { status: to, ...fields(req.body || {}) } },
      { new: true },
    );
    if (!seat) throw problem(409, "Seat unavailable for this action");
    return { seat, message: "Seat updated" };
  });
}
const blockSeat = transition(["AVAILABLE", "RESERVED"], "BLOCKED", (b) => ({
  blockedReason: b.reason || "Blocked by administrator",
}));
const unblockSeat = transition(["BLOCKED"], "AVAILABLE", () => ({
  blockedReason: "",
  reservedFor: "",
}));
const reserveSeat = transition(["AVAILABLE"], "RESERVED", (b) => ({
  reservedFor: b.reservedFor || "Library Administration",
}));
const unreserveSeat = transition(["RESERVED"], "AVAILABLE", () => ({
  reservedFor: "",
}));
module.exports = {
  getAvailabilitySummary,
  allocate,
  assignDailySeat,
  getAllSeats,
  getAvailableSeats,
  getSpecialSeats,
  getSeatById,
  getRoster,
  setLegacyShift,
  vacateSeat,
  changeStudentSeat,
  blockSeat,
  unblockSeat,
  reserveSeat,
  unreserveSeat,
};

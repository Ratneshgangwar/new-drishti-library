const { Queue } = require("../memberServices/models");
const { requireSeatPayment } = require("../memberServices/payments");
const { setShift } = require("../attendance/store");
const mongoose = require("mongoose");
const SeatRequest = require("../models/SeatRequest");
const Seat = require("../models/Seat");
const Student = require("../models/Student");
const { valid, available, problem } = require("../models/Seat").studyShifts;

function endpoint(action, code = 200) {
  return async (req, res) => {
    try {
      res.status(code).json({ success: true, ...(await action(req)) });
    } catch (err) {
      const status =
        err.status ||
        (["CastError", "ValidationError"].includes(err.name) ? 400 : 500);
      if (status === 500) console.error("Seat request failed", err);
      res
        .status(status)
        .json({
          success: false,
          message: status === 500 ? "Seat request failed" : err.message,
        });
    }
  };
}
const requestSeat = endpoint(
  (req) =>
    mongoose.connection.transaction(async (session) => {
      const { seatId, shift, reason } = req.body;
      if (!valid(shift)) throw problem(400, "Select a daily shift");
      // Serialize submissions from the same student, including concurrent tabs.
      const student = await Student.findByIdAndUpdate(
        req.user.id,
        { $inc: { __v: 1 } },
        { new: true, session },
      );
      if (!student) throw problem(404, "Student not found");
      if (["blocked", "inactive"].includes(student.accountStatus))
        throw problem(403, "Account is blocked or inactive");
      if (student.preferredShift && student.preferredShift !== shift)
        throw problem(409, "Select your registered timing");
      if (student.seat)
        throw problem(409, "You already have an allocated seat");
      if (
        await SeatRequest.exists({
          student: student._id,
          status: "PENDING",
        }).session(session)
      )
        throw problem(409, "You already have a pending seat request");
      await requireSeatPayment(student._id, session);
      const seat = await Seat.findById(seatId).session(session);
      if (!seat) throw problem(404, "Seat not found");
      if (!available(seat, shift))
        throw problem(409, "Seat unavailable for this timing");
      const [request] = await SeatRequest.create(
        [{ student: student._id, seat: seat._id, shift, reason: reason || "" }],
        { session },
      );
      await request.populate("seat", "seatNumber seatType status");
      await request.populate(
        "student",
        "studentId fullName email mobile accountStatus",
      );
      return { request, message: "Seat request submitted" };
    }),
  201,
);

const approveSeatRequest = endpoint((req) =>
  mongoose.connection.transaction(async (session) => {
    const request = await SeatRequest.findOne({
      _id: req.params.id,
      status: "PENDING",
    }).session(session);
    if (!request) throw problem(409, "Request no longer pending");
    // An admin explicitly supplies the timing for old pending requests.
    const shift = request.shift || req.body?.shift;
    if (!valid(shift))
      throw problem(400, "Select a timing for this older request");
    const student = await Student.findById(request.student).session(session);
    if (!student || student.seat || ["blocked", "inactive"].includes(student.accountStatus))
      throw problem(409, "Student cannot receive this allocation");
    await requireSeatPayment(student._id, session);
    const seat = await Seat.findById(request.seat).session(session);
    if (!seat || !available(seat, shift))
      throw problem(409, "Seat unavailable for this timing");
    seat.allocations.push({ student: student._id, shift });
    seat.status = "OCCUPIED";
    student.seat = seat._id;
    student.preferredShift = shift;
    request.shift = shift;
    request.status = "APPROVED";
    request.reviewedBy = req.user.id;
    request.reviewedAt = new Date();
    await seat.save({ session });
    await student.save({ session });
    await request.save({ session });
    await setShift(student._id, shift, session);
      await Queue.deleteOne({student: student._id}, {session});
    return {
      message: "Seat approved for " + shift,
      seat: {
        id: seat._id,
        seatNumber: seat.seatNumber,
        seatType: seat.seatType,
        status: seat.status,
      },
      student: {
        id: student._id,
        studentId: student.studentId,
        fullName: student.fullName,
      },
      request: { id: request._id, status: request.status, shift },
    };
  }),
);

function list(filter) {
  return endpoint(async (req) => {
    const requests = await SeatRequest.find(filter(req))
      .populate("seat", "-allocations")
      .populate(
        "student",
        "studentId fullName email mobile accountStatus preferredShift",
      )
      .populate("reviewedBy", "studentId fullName email")
      .sort({ createdAt: req.user.role === "admin" ? 1 : -1 });
    return { requests, count: requests.length };
  });
}
const getMySeatRequests = list((req) => ({ student: req.user.id }));
const getPendingSeatRequests = list(() => ({ status: "PENDING" }));
function finish(status) {
  return endpoint(async (req) => {
    const filter = { _id: req.params.id, status: "PENDING" };
    const changes = { status };
    if (status === "CANCELLED") filter.student = req.user.id;
    else
      Object.assign(changes, {
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
        adminRemark: req.body?.adminRemark || "Rejected by admin",
      });
    const request = await SeatRequest.findOneAndUpdate(
      filter,
      { $set: changes },
      { new: true },
    );
    if (!request) throw problem(409, "Request no longer pending");
    return { request, message: "Seat request " + status.toLowerCase() };
  });
}
const rejectSeatRequest = finish("REJECTED");
const cancelSeatRequest = finish("CANCELLED");
module.exports = {
  requestSeat,
  getMySeatRequests,
  getPendingSeatRequests,
  approveSeatRequest,
  rejectSeatRequest,
  cancelSeatRequest,
};

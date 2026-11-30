const mongoose = require("mongoose");

const masks = new Map([
  ["8 AM – 2 PM", 1],
  ["2 PM – 8 PM", 2],
  ["8 AM – 8 PM", 3],
  ["8 PM – 8 AM", 4],
  ["24 Hours", 1 | 2 | 4],
]);
const shifts = [...masks.keys()];
const valid = (shift) => masks.has(shift);
function available(seat, shift) {
  if (
    !valid(shift) ||
    seat.student ||
    ["BLOCKED", "RESERVED"].includes(seat.status)
  )
    return false;
  const entries = seat.allocations || [];
  if (seat.status === "OCCUPIED" && !entries.length) return false;
  return entries.every(
    (entry) =>
      valid(entry.shift) && !(masks.get(entry.shift) & masks.get(shift)),
  );
}
function problem(status, message) {
  return Object.assign(new Error(message), { status });
}

const seatSchema = new mongoose.Schema(
  {
    seatNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    seatType: {
      type: String,
      enum: ["NORMAL", "SPECIAL"],
      required: true,
      default: "NORMAL",
    },

    status: {
      type: String,
      enum: ["AVAILABLE", "OCCUPIED", "BLOCKED", "RESERVED"],
      default: "AVAILABLE",
    },

    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
    },

    allocations: [
      {
        _id: false,
        student: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Student",
          required: true,
        },
        shift: { type: String, enum: shifts, required: true },
      },
    ],

    section: {
      type: String,
      default: "MAIN",
      trim: true,
    },

    floor: {
      type: Number,
      default: 1,
    },

    blockedReason: {
      type: String,
      default: "",
      trim: true,
    },

    reservedFor: {
      type: String,
      default: "",
      trim: true,
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

seatSchema.statics.studyShifts = { shifts, valid, available, problem };

const Seat = mongoose.model("Seat", seatSchema);

module.exports = Seat;

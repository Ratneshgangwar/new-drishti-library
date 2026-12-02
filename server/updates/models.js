const mongoose = require("mongoose");
const { Schema } = mongoose;
const Notice = mongoose.model(
  "LibraryNotice",
  new Schema(
    {
      title: String,
      message: String,
      kind: String,
      audience: String,
      from: String,
      through: String,
      archived: { type: Boolean, default: false },
    },
    { timestamps: true },
  ),
);
const changes = new Schema(
  {
    student: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    seat: Schema.Types.ObjectId,
    seatNumber: String,
    targetSeat: Schema.Types.ObjectId,
    targetSeatNumber: String,
    previous: String,
    requested: String,
    status: { type: String, default: "Pending" },
  },
  { timestamps: true },
);
changes.index(
  { student: 1 },
  { unique: true, partialFilterExpression: { status: "Pending" } },
);
changes.add({hiddenFeedStatus:String});
const Change = mongoose.model("ShiftChange", changes);
const Device = mongoose.model(
  "ReminderDevice",
  new Schema({
    endpoint: { type: String, unique: true },
    student: { type: Schema.Types.ObjectId, ref: "Student", index: true },
    keys: { auth: String, p256dh: String },
    sentFor: String,
    lease: Date,
  }),
);
const Settings = mongoose.model(
  "ReminderKeys",
  new Schema({
    _id: String,
    publicKey: String,
    privateKey: { type: String, select: false },
  }),
);
module.exports = { Notice, Change, Device, Settings };

const mongoose = require("mongoose");
const { Schema } = mongoose;
const owner = { type: Schema.Types.ObjectId, ref: "Student", required: true };
const receipt = new Schema(
  {
    student: owner,
    receivedBy: { type:Schema.Types.ObjectId, ref:"Student" },
    allocations: {type:[new Schema({from:String, through:String, amountPaise:Number},{_id:false})], default:undefined},
    unappliedPaise: Number,
    providerPaymentId: String,
    name: String,
    libraryId: String,
    amountPaise: Number,
    mode: { type: String, enum: ["Cash", "UPI", "Razorpay"] },
    from: String,
    through: String,
    requestId: String,
    voidedAt: Date,
    voidedBy: Schema.Types.ObjectId,
    voidReason: String,
  },
  { timestamps: true },
);
receipt.index({ requestId: 1 }, { unique: true });
receipt.index({ student: 1, from: 1, through: 1 });

const queue = new Schema(
  { student: owner, shift: String },
  { timestamps: true },
);
queue.index({ student: 1 }, { unique: true });
queue.index({ shift: 1, createdAt: 1 });

const leave = new Schema(
  {
    student: owner,
    day: String,
    shift: String,
    reason: String,
    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "Student" },
  },
  { timestamps: true },
);
leave.index({ student: 1, day: 1 }, { unique: true });
leave.index({ status: 1, day: 1 });

const issue = new Schema(
  {
    student: owner,
    seatNumber: String,
    description: String,
    status: {
      type: String,
      enum: ["Open", "In progress", "Resolved"],
      default: "Open",
    },
  },
  { timestamps: true },
);
leave.add({hiddenFeedStatus:String});
issue.add({hiddenFeedStatus:String});
const charge = new Schema({ student: owner, from: String, through: String, amountPaise: Number }, { timestamps: true });
charge.index({student:1, from:1, through:1}, {unique:true});
module.exports = {
  PaymentOrder: mongoose.model("LibraryPaymentOrder", new Schema({
    orderId: {type:String, required:true, unique:true}, student:owner, keyId:String, amountPaise:Number,
    allocations:[new Schema({from:String, through:String, billed:Number, amountPaise:Number},{_id:false})]
  }, {timestamps:true})),
  FeeCharge: mongoose.model("FeeCharge", charge),
  Receipt: mongoose.model("FeeReceipt", receipt),
  Queue: mongoose.model("SeatWaitingEntry", queue),
  Leave: mongoose.model("StudyLeave", leave),
  Issue: mongoose.model("SeatIssue", issue),
};

const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    preferredShift: {
      type: String,
      enum: require("../models/Seat").studyShifts.shifts,
    },
    // STUDENT ID
    studentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    // PERSONAL DETAILS
    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    mobile: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    joiningDate: String,
    fullFeeBeforeSeat: Boolean,
    monthlyFeePaise: { type:Number, min:1 },
    parentMobile: String,
    aadhaarBackKey: {type:String, select:false},
    fatherName: {
      type: String,
      required: true,
      trim: true,
    },

    motherName: {
      type: String,
      default: "",
      trim: true,
    },

    address: {
      type: String,
      required: true,
      trim: true,
    },

    course: {
      type: String,
      default: "",
      trim: true,
    },

    // PROFILE PHOTO - CLOUDFLARE R2
    photo: {
      url: {
        type: String,
        default: "",
      },

      // Stores R2 object key, not public URL.
      // Example: students/LIB00001/photo/image.png
      publicId: {
        type: String,
        default: "",
      },
    },

    // AADHAAR DOCUMENT - PRIVATE R2 STORAGE
    aadhaarDocument: {
      url: {
        type: String,
        default: "",
      },

      // Stores private R2 object key.
      publicId: {
        type: String,
        default: "",
      },

      verified: {
        type: Boolean,
        default: false,
      },
    },

    // USER ROLE
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
    },

    // ACCOUNT STATUS
    accountStatus: {
      type: String,
      enum: ["pending", "active", "blocked", "inactive"],
      default: "pending",
    },

    // SEAT
    seat: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Seat",
      default: null,
    },

    // MEMBERSHIP
    membership: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Membership",
      default: null,
    },

    // LAST LOGIN
    lastLogin: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// INDEXES
studentSchema.index({ createdAt: -1 });

studentSchema.add({
  resetHash: {type:String,select:false,index:{sparse:true}},
  resetExpires: {type:Date,select:false},
  resetRequestedAt: {type:Date,select:false},
  sessionVersion: {type:Number,default:0}
});

module.exports = mongoose.model("Student", studentSchema);

const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");
const morgan = require("morgan");
const path = require("path");

dotenv.config();

const connectDB = require("./config/db");

const studentRoutes = require("./routes/studentRoutes");
const seatRoutes = require("./routes/seatRoutes");
const seatRequestRoutes = require("./routes/seatRequestRoutes");
const adminRoutes = require("./routes/adminRoutes");
const attendanceRoutes = require("./attendance/routes");
const { initialize: initializeAttendance } = require("./attendance/store");

const app = express();
const PORT = process.env.PORT || 5000;

// Security
app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  }),
);

// CORS
const allowedOrigins = [
  "http://localhost:5173",
  "https://new-drishti-library.gangwarratnesh124.workers.dev/",
  "https://newdrishtilibrary.live",
  "https://www.newdrishtilibrary.live",
  ,
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.warn("CORS blocked request from:", origin);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);

const onlineFees = require("./memberServices/razorpay");
app.post("/api/payments/razorpay/webhook",express.raw({type:"application/json",limit:"256kb"}),onlineFees.webhook);

// Body parsers
app.use(express.json({ limit: "10mb" }));
app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  }),
);

// Request logger
app.use(morgan("dev"));

// Legacy local uploads
const serverUploadDirectory = path.join(__dirname, "uploads");
const legacyUploadDirectory = path.join(process.cwd(), "uploads");

app.use("/uploads", express.static(serverUploadDirectory));

if (
  path.resolve(legacyUploadDirectory) !== path.resolve(serverUploadDirectory)
) {
  app.use("/uploads", express.static(legacyUploadDirectory));
}

// R2 configuration check
console.log("R2 CONFIG CHECK:", {
  accountId: Boolean(process.env.R2_ACCOUNT_ID),
  accessKey: Boolean(process.env.R2_ACCESS_KEY_ID),
  secretKey: Boolean(process.env.R2_SECRET_ACCESS_KEY),
  bucket: Boolean(process.env.R2_BUCKET_NAME),
  endpoint: Boolean(process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID),
});

// API routes
const portalAlerts = require("./notifications/portal");
app.use("/api/portal-alerts", portalAlerts.router);
app.use("/api", portalAlerts.observe);
app.use("/api/payments/razorpay", onlineFees.router);
app.use("/api/students", studentRoutes);
app.use("/api/seats", seatRoutes);
app.use("/api/seat-requests", seatRequestRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/member-services", require("./memberServices/routes"));

app.use("/api/updates", require("./updates/routes"));

app.use("/api/exams", require("./exams/routes").router);

app.use("/api/community", require("./routes/community"));
app.use("/api/feedback", require("./routes/feedbackRoutes"));

// Home route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Library Management System API is running",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  console.error("GLOBAL ERROR:", err.message);
  const statusCode = err.status || err.statusCode || 500;

  res.status(statusCode).json({
    success: false,
    message: statusCode === 500 ? "Internal server error" : err.message,
  });
});

// Start the API after MongoDB and attendance are ready
async function startServer() {
  await connectDB();
  await initializeAttendance();
  await require("./exams/routes").Exam.init();
  await Promise.all(
    Object.values(require("./memberServices/models")).map((model) =>
      model.init(),
    ),
  );

  await Promise.all(
    Object.values(require("./updates/models")).map((model) => model.init()),
  );
  console.log("Attendance initialized");

  app.listen(PORT, () => {
    console.log("=================================");
    console.log(`Server running on port ${PORT}`);
    console.log("Cloudflare R2 storage configured");
    console.log("=================================");
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error.message);
  process.exit(1);
});

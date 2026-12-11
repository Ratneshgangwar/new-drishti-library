const jwt = require("jsonwebtoken");

const Student = require("../models/Student");

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: "Authorization token is required",
      });
    }

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Invalid authorization format",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Token is missing",
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    let account;
    try {
      account = await Student.findById(decoded.id).select("role accountStatus sessionVersion").lean();
    } catch (error) {
      return next(error);
    }
    if (!account || account.role !== decoded.role || ["inactive", "blocked"].includes(account.accountStatus)) {
      return res.status(403).json({ success: false, message: "Account unavailable." });
    }
    res.set("Cache-Control", "private, no-store");
    if ((decoded.sessionVersion || 0) !== (account.sessionVersion || 0)) {
      return res.status(401).json({success:false,message:"Your password changed. Please sign in again."});
    }
    req.user = decoded;

    next();
  } catch (error) {
    console.error("Auth Middleware Error:", error.message);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

module.exports = authMiddleware;

const multer = require("multer");

const imageTypes = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

const aadhaarTypes = [
  ...imageTypes,
  "application/pdf",
];

const fileFilter = (req, file, cb) => {
  if (file.fieldname === "photo") {
    if (imageTypes.includes(file.mimetype)) {
      return cb(null, true);
    }

    return cb(
      new Error(
        "Profile photo must be JPG, JPEG, PNG or WEBP.",
      ),
      false,
    );
  }

  if (file.fieldname === "aadhaarDocument") {
    if (aadhaarTypes.includes(file.mimetype)) {
      return cb(null, true);
    }

    return cb(
      new Error(
        "Aadhaar document must be JPG, JPEG, PNG, WEBP or PDF.",
      ),
      false,
    );
  }

  return cb(
    new Error("Unsupported upload field."),
    false,
  );
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 2,
  },
});

module.exports = upload;

const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");

const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { randomUUID } = require("crypto");

let s3Client;

function requiredEnv(name) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing R2 environment variable: ${name}`);
  }

  return value;
}

function getBucket() {
  return requiredEnv("R2_BUCKET_NAME");
}

function getS3Client() {
  if (s3Client) return s3Client;

  const endpoint =
    process.env.R2_ENDPOINT?.trim() ||
    `https://${requiredEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`;

  s3Client = new S3Client({
    region: "auto",
    endpoint: endpoint.replace(/\/+$/, ""),
    forcePathStyle: true,
    maxAttempts: 3,
    credentials: {
      accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY"),
    },
  });

  return s3Client;
}

function isR2Key(key) {
  return (
    typeof key === "string" &&
    key.startsWith("students/") &&
    !key.includes("..")
  );
}

const extensionByMime = new Map([
  ["image/jpeg", ".jpg"],
  ["image/jpg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["application/pdf", ".pdf"],
]);

async function uploadToR2(file, studentId, fileType) {
  if (!Buffer.isBuffer(file?.buffer) || file.buffer.length === 0) {
    throw new Error(
      "Upload buffer is missing or empty. Check multer.memoryStorage().",
    );
  }

  if (typeof studentId !== "string" || !/^[A-Za-z0-9_-]+$/.test(studentId)) {
    throw new Error("Invalid student ID for R2 upload.");
  }

  if (fileType !== "photo" && fileType !== "aadhaar") {
    throw new Error("Invalid R2 file type.");
  }

  const extension = extensionByMime.get(file.mimetype);

  if (!extension || (fileType === "photo" && extension === ".pdf")) {
    throw new Error("Unsupported file type for this upload.");
  }

  const key = `students/${studentId}/${fileType}/${randomUUID()}${extension}`;
  const contentType =
    file.mimetype === "image/jpg" ? "image/jpeg" : file.mimetype;

  try {
    const bucket = getBucket();

    const result = await getS3Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentLength: file.buffer.length,
        ContentType: contentType,
      }),
    );

    console.info("R2_UPLOAD_OK", {
      bucket,
      type: fileType,
      bytes: file.buffer.length,
      status: result.$metadata?.httpStatusCode,
      requestId: result.$metadata?.requestId,
    });

    return key;
  } catch (error) {
    console.error("R2_UPLOAD_FAILED", {
      type: fileType,
      name: error.name,
      code: error.code || error.Code,
      message: error.message,
      status: error.$metadata?.httpStatusCode,
      requestId: error.$metadata?.requestId,
    });

    throw error;
  }
}

async function getR2SignedUrl(key) {
  if (!isR2Key(key)) return "";

  return getSignedUrl(
    getS3Client(),
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
    }),
    { expiresIn: 300 },
  );
}

async function deleteR2Object(key) {
  if (!isR2Key(key)) return;

  await getS3Client().send(
    new DeleteObjectCommand({
      Bucket: getBucket(),
      Key: key,
    }),
  );
}

async function uploadCommunityFile(buffer, type) {
  const extension = extensionByMime.get(type);
  if (!extension) throw new Error("Invalid community file type.");
  const key = `community/${randomUUID()}${extension}`;
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      Body: buffer,
      ContentType: type,
    }),
  );
  return key;
}

function communityObject(key) {
  if (!/^community\/[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/.test(key))
    throw new Error("Invalid community attachment.");
  return { Bucket: getBucket(), Key: key };
}

function communityFileUrl(key) {
  return getSignedUrl(
    getS3Client(),
    new GetObjectCommand(communityObject(key)),
    { expiresIn: 300 },
  );
}

function deleteCommunityFile(key) {
  return getS3Client().send(new DeleteObjectCommand(communityObject(key)));
}

module.exports = {
  uploadCommunityFile,
  communityFileUrl,
  deleteCommunityFile,
  uploadToR2,
  getR2SignedUrl,
  deleteR2Object,
  isR2Key,
};

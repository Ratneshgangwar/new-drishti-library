const {getR2SignedUrl,isR2Key} = require("./r2Storage");

function aadhaarStatus(front, backKey) {
  const frontUploaded = Boolean(isR2Key(front?.publicId) || front?.url);
  const backUploaded = isR2Key(backKey);
  return {uploaded:frontUploaded || backUploaded, verified:Boolean(front?.verified), frontUploaded, backUploaded};
}

function aadhaarUrl(front, backKey, side) {
  if (side === "back") return isR2Key(backKey) ? getR2SignedUrl(backKey) : "";
  if (side === "front") return isR2Key(front?.publicId) ? getR2SignedUrl(front.publicId) : front?.url || "";
  return "";
}
module.exports = {aadhaarStatus,aadhaarUrl};

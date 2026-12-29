const centre = {latitude: 28.2984279, longitude: 79.8019099};
const radius = 15;
const radians = degrees => degrees * Math.PI / 180;

function checkLocation(fix, now = Date.now()) {
  const {latitude, longitude, accuracy, timestamp} = fix || {};
  if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy <= 0 ||
      timestamp > now + 5000 || now - timestamp > 30000) {
    throw Object.assign(new Error("Get a fresh location and retry."), {code: 400});
  }
  const h = Math.sin(radians(latitude - centre.latitude) / 2) ** 2 +
    Math.cos(radians(centre.latitude)) * Math.cos(radians(latitude)) *
    Math.sin(radians(longitude - centre.longitude) / 2) ** 2;
  const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
  if (distance - accuracy > radius) throw Object.assign(new Error("Outside the library check-in area."), {code: 403});
  if (distance + accuracy > radius) throw Object.assign(new Error("Location unclear. Retry location."), {code: 409});
  return {latitude, longitude, accuracy, distance: Math.round(distance * 10) / 10};
}

module.exports = {checkLocation};

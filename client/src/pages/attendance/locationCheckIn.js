import api from "../../services/api";

export async function locationCheckIn() {
  if (!navigator.geolocation) throw new Error("Location unavailable. Open this page in your phone browser or use the reception QR.");
  const fix = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
    err => reject(new Error(err.code === 1 ? "Allow precise location in your browser settings and retry." : "Could not get a fresh location. Please retry.")),
    {enableHighAccuracy:true, maximumAge:0, timeout:20000}));
  const {latitude, longitude, accuracy} = fix.coords;

  return (await api.post("/attendance/location", {location:{latitude, longitude, accuracy, timestamp:fix.timestamp}})).data;
}

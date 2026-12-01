const SeatRequest = require("../models/SeatRequest");
const { Leave, Issue } = require("../memberServices/models");
const { Change } = require("./models");
const sources = new Map([
  ["seat", SeatRequest],
  ["leave", Leave],
  ["issues", Issue],
  ["changes", Change],
]);
const visible = {
  $expr: { $ne: ["$status", { $ifNull: ["$hiddenFeedStatus", ""] }] },
};
async function list() {
  const batches = await Promise.all(
    [...sources].map(async ([type, model]) => {
      const rows = await model
        .find(visible)
        .sort({ updatedAt: -1 })
        .limit(20)
        .populate("student", "fullName studentId")
        .lean();
      return rows.map((r) => ({
        type,
        id: r._id,
        status: r.status,
        at: r.updatedAt,
        name: r.student?.fullName,
        libraryId: r.student?.studentId,
        detail: r.day || r.seatNumber || r.shift || "",
      }));
    }),
  );
  return batches
    .flat()
    .sort((a, b) => b.at - a.at)
    .slice(0, 20);
}
module.exports = { sources, visible, list };

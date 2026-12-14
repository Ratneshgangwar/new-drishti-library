const webpush = require("web-push");
const { Device, Settings } = require("./models");
const { monthlyCycle, reminder } = require("../memberServices/monthlyCycle");
const { ledger } = require("../memberServices/ledger");
const { dateAt } = require("../attendance/calendar");

function renewal(periods, today) {
  let end;
  for (const p of [...periods].sort((a, b) => a.from.localeCompare(b.from))) {
    if (p.through < today) continue;
    const next = end
      ? new Date(Date.parse(end) + 86400000).toISOString().slice(0, 10)
      : today;
    if (p.from > next) break;
    if (!end || end < p.through) end = p.through;
  }
  if (!end) return null;
  const days = (Date.parse(end) - Date.parse(today)) / 86400000;
  return days <= 3 ? { end, days } : null;
}
async function keys() {
  let row = await Settings.findById("v1").select("+privateKey");
  if (!row) {
    try {
      row = await Settings.create({
        _id: "v1",
        ...webpush.generateVAPIDKeys(),
      });
    } catch (e) {
      if (e.code !== 11000) throw e;
      row = await Settings.findById("v1").select("+privateKey");
    }
  }
  return row;
}
function validSubscription(sub) {
  try {
    const u = new URL(sub.endpoint);
    const allowed = [
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "web.push.apple.com",
    ];
    const host = u.hostname;
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash &&
      (allowed.includes(host) ||
        host.endsWith(".notify.windows.com") ||
        host.endsWith(".push.apple.com")) &&
      sub.endpoint.length < 4096 &&
      /^[\w-]{22}$/.test(sub.keys.auth) &&
      /^[\w-]{87}$/.test(sub.keys.p256dh)
    );
  } catch {
    return false;
  }
}
async function deliver() {
  const today = dateAt(Date.now()),
    vapid = await keys();
  const devices = await Device.find()
    .populate("student", "accountStatus role joiningDate fullName monthlyFeePaise")
    .lean();
  const eligible = devices.filter(
    (d) =>
      d.student?.role === "student" &&
      !["inactive", "blocked"].includes(d.student.accountStatus),
  );
  const receipts = await ledger({
    student: { $in: eligible.map((d) => d.student._id) },

  });
  const periods = new Map();
  for (const r of receipts) {
    const id = String(r.student);
    if (!periods.has(id)) periods.set(id, []);
    periods.get(id).push(r);
  }
  let sent = 0,
    failed = 0;
  async function send(device) {
    const due = monthlyCycle(device.student.joiningDate,periods.get(String(device.student._id)) || [],today);
    const message = reminder(due,device.student);
    if (!message || device.sentFor === message.tag) return;
    const claim = {
      _id: device._id,
      student: device.student._id,
      sentFor: { $ne: message.tag },
      $or: [{ lease: null }, { lease: { $lt: new Date() } }],
    };
    const lease = new Date(Date.now() + 120000);
    if (!(await Device.updateOne(claim, { $set: { lease } })).modifiedCount)
      return;
    const owned = { _id: device._id, student: device.student._id, lease };
    try {
      await webpush.sendNotification(
        { endpoint: device.endpoint, keys: device.keys },
        JSON.stringify(message),
        {
          TTL: 3600,
          timeout: 10000,
          vapidDetails: {
            subject:
              "https://new-drishti-library.gangwarratnesh124.workers.dev",
            publicKey: vapid.publicKey,
            privateKey: vapid.privateKey,
          },
        },
      );
      await Device.updateOne(owned, {
        $set: { sentFor: message.tag },
        $unset: { lease: 1 },
      });
      sent++;
    } catch (e) {
      if ([404, 410].includes(e.statusCode)) await Device.deleteOne(owned);
      else {
        await Device.updateOne(owned, { $unset: { lease: 1 } });
        failed++;
      }
    }
  }
  for (let i = 0; i < eligible.length; i += 8)
    await Promise.all(eligible.slice(i, i + 8).map(send));
  return { sent, failed };
}
module.exports = { renewal, keys, validSubscription, deliver };

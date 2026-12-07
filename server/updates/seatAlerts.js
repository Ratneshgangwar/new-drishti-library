const webpush = require("web-push");
const { Device } = require("./models");
const { keys, validSubscription } = require("./reminders");
const Student = require("../models/Student");
const adminOnly = require("../middleware/adminMiddleware");

async function send(device, vapid, tag) {
  try {
    await webpush.sendNotification(
      { endpoint: device.endpoint, keys: device.keys }, JSON.stringify({ tag }),
      { TTL: 3600, urgency: "high", timeout: 8000, vapidDetails: {
        subject: "https://newdrishtilibrary.live", publicKey: vapid.publicKey, privateKey: vapid.privateKey
      }}
    );
  } catch (err) {
    if ([404, 410].includes(err.statusCode))
      await Device.deleteOne({ _id: device._id, student: device.student, endpoint: device.endpoint });
    throw err;
  }
}

async function notifySeatIssue(issueId) {
  const admins = await Student.find({ role:"admin", accountStatus:{ $nin:["blocked","inactive"] } }).distinct("_id");
  const devices = await Device.find({ student:{ $in:admins } }).lean();
  if (!devices.length) return;
  const vapid = await keys();
  const results = await Promise.allSettled(devices.map(d => send(d, vapid, "issue-" + issueId)));
  if (results.some(r => r.status === "rejected")) console.warn("Some seat issue alerts could not be delivered");
}

function mount(router, endpoint) {
  router.get("/admin-alerts/key", adminOnly, endpoint(async () => ({ publicKey:(await keys()).publicKey })));
  router.post("/admin-alerts/enable", adminOnly, endpoint(async req => {
    const sub = req.body;
    if (!validSubscription(sub)) throw Object.assign(new Error("Unsupported push subscription."), {status:400});
    const device = await Device.findOneAndUpdate({ endpoint:sub.endpoint }, { $set:{
      student:req.user.id, keys:{ auth:sub.keys.auth, p256dh:sub.keys.p256dh }
    } }, {upsert:true,new:true});
    await send(device, await keys(), "seat-alert-test");
    return {success:true};
  }));
  router.delete("/admin-alerts", adminOnly, endpoint(async req => {
    await Device.deleteOne({ student:req.user.id, endpoint:String(req.body.endpoint) });
    return {success:true};
  }));
}
module.exports = { mount, notifySeatIssue };

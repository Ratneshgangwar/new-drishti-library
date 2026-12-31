const mongoose = require("mongoose");
const {Period, Mark, Closure, shifts} = require("./store");
const {bounds, shiftDay, daily, dateAt} = require("./calendar");
const {Leave} = require("../memberServices/models");
const Student = require("../models/Student");
const {Phones, send} = require("../notifications/portal");
const {keys} = require("../updates/reminders");

const Help = mongoose.model("AttendanceHelp", new mongoose.Schema({
  _id:String, student:mongoose.Schema.Types.ObjectId, name:String, libraryId:String,
  seat:String, day:String, shift:String, reason:String, resolved:{type:Boolean,default:false}
}, {timestamps:true}));

async function today(id, now = Date.now()) {
  const period = await Period.findOne({student:id,end:null}).lean();
  const day = period ? shiftDay(now,period.shift) : dateAt(now);
  const key = {student:id,day};
  const mark = await Mark.findOne(key).lean();
  if (mark) return {day,status:"Present",shift:mark.shift,at:mark.at};
  if (!period) return {day,status:"Unscheduled"};
  const [closed,leave,student] = await Promise.all([
    Closure.exists({_id:day}), Leave.exists({...key,status:"Approved",shift:period.shift}),
    Student.exists({_id:id,role:"student",seat:{$ne:null},accountStatus:{$nin:["blocked","inactive"]}})
  ]);
  if (!student) return {day,status:"Unscheduled"};
  const cell = daily(day,[period],null,Boolean(closed),now);
  return {day,...(cell || {status:"Unscheduled"}), ...(cell && !closed && leave ? {status:"Leave"} : {})};
}

async function requestHelp(req) {
  const state = await today(req.user.id);
  if (state.status !== "Pending") throw Object.assign(new Error("Refresh your attendance status. Help is available during a pending shift."),{code:409});
  const reason = req.body?.reason;
  if (typeof reason !== "string" || !reason.trim() || reason.length > 400)
    throw Object.assign(new Error("Include the check-in error."),{code:400});
  const student = await Student.findById(req.user.id).select("studentId fullName seat").populate("seat","seatNumber").lean();
  const key = req.user.id + "/" + state.day;
  const result = await Help.updateOne({_id:key},{$setOnInsert:{student:req.user.id,name:student.fullName,libraryId:student.studentId,
    seat:student.seat?.seatNumber,day:state.day,shift:state.shift,reason:reason.trim()}},{upsert:true});
  return {success:true,changed:Boolean(result.upsertedCount)};
}

function startReminders() {
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      const now = Date.now();
      const ending = shifts.filter(shift => {
        const remaining = bounds(shiftDay(now,shift),shift)[1] - now;
        return remaining > 0 && remaining <= 30 * 60000;
      });
      if (!ending.length) return;
      const periods = await Period.find({end:null,shift:{$in:ending}}).select("student shift").lean();
      const phones = await Phones.find({role:"student",deliveryReady:{$ne:false},owner:{$in:periods.map(p=>p.student)}}).lean();
      if (!phones.length) return;
      const vapid = await keys();
      for (const phone of phones) {
        const current = Date.now();
        const period = periods.find(p=>String(p.student)===String(phone.owner));
        const day = shiftDay(current,period.shift);
        const end = bounds(day,period.shift)[1];
        if (phone.attendanceReminder === day || current >= end || end-current > 1800000) continue;
        const state = await today(phone.owner,current);
        if (state.status !== "Pending" || state.shift !== period.shift) continue;
        const claim = await Phones.updateOne({_id:phone._id,owner:phone.owner,attendanceReminder:{$ne:day}},{$set:{attendanceReminder:day}});
        if (!claim.modifiedCount) continue;
        try {
          await send(phone,vapid,{text:"Your shift ends soon. Mark your attendance before you leave.",url:"/attendance",tag:"attendance-"+day},Math.max(1,Math.floor((end-current)/1000)));
        } catch {
          await Phones.updateOne({_id:phone._id,attendanceReminder:day},{$unset:{attendanceReminder:1}});
        }
      }
    } catch {console.warn("Attendance reminder check could not finish.");}
    finally {running=false;}
  }
  void tick();
  setInterval(tick,60000).unref();
}
module.exports = {today,Help,requestHelp,startReminders};

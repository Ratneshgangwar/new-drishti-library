// Called only after the route has successfully saved its changes.
const mongoose = require("mongoose");
const Student = require("../models/Student");
const { Change } = require("../updates/models");
const { Receipt } = require("../memberServices/models");
const { dateAt } = require("../attendance/calendar");

async function events(route, req, data, code) {
  const actor = req.user?.id;
  const params = req.params;
  const body = req.body || {};
  const toStudent = (id, text, url="/dashboard/updates") => id && ({role:"student", owner:id, text, url});
  const toAdmin = (text, panel) => ({role:"admin", text, url:"/admin/dashboard?panel="+panel});
  async function named(action, panel, studentId=actor) {
    const person = studentId && await Student.findById(studentId).select("fullName studentId").lean();
    const name = person ? [person.fullName, person.studentId].filter(Boolean).join(" · ") : "A student";
    return toAdmin(name + " " + action, panel);
  }
  switch (route) {
    case "POST /attendance/help":
      if (data.changed) return named("requested help with attendance.", "attendance");
      break;
    case "POST /member-services/upi/:id/report":
      if (data.changed) return toAdmin(data.name+" ("+data.libraryId+") reported a UPI payment of ₹"+(data.amountPaise/100).toLocaleString("en-IN")+". Pending bank verification.","fees");
      break;
    case "PATCH /member-services/upi/:id/review":
      if (data.changed) return toStudent(data.student,"Your ₹"+(data.amountPaise/100).toLocaleString("en-IN")+" UPI payment "+(data.status==="Confirmed" ? "was confirmed. Your receipt is ready." : "report was rejected. Open Fees for details."),"/member-services");
      break;
    case "POST /seat-requests/":
      return named("requested seat " + data.request.seat.seatNumber + " (" + data.request.shift + ").","requests");
    case "PATCH /seat-requests/:id/approve":
      return toStudent(data.student.id,"Your seat " + data.seat.seatNumber + " is approved for " + data.request.shift + ".");
    case "PATCH /seat-requests/:id/reject":
      return toStudent(data.request.student,"Your seat request was rejected. Open your dashboard for details.");
    case "PATCH /seat-requests/:id/cancel": return named("cancelled a seat request.","requests");
    case "PATCH /seats/assign": return toStudent(body.studentId,data.message,"/dashboard");
    case "PATCH /seats/change": return toStudent(data.student.id,"Your seat has changed to " + data.newSeat.seatNumber + ".","/dashboard");
    case "PATCH /seats/:id/vacate": return toStudent(data.studentId,"Your seat allocation has been released.","/dashboard");
    case "POST /updates/changes": return named(body.seatId ? "requested a seat change." : "requested a shift change.","notices");
    case "PATCH /updates/changes/:id": {
      const row = await Change.findById(params.id).lean();
      return row && toStudent(row.student,"Your " + (row.targetSeat ? "seat" : "shift") + " change was " + row.status.toLowerCase() + ".");
    }
    case "POST /member-services/issues": return named("reported a seat issue.","issues");
    case "PATCH /member-services/issues/:id": return toStudent(data.student,"Your seat issue is now " + data.status.toLowerCase() + ".","/member-services?tab=issues");
    case "POST /member-services/leave": return named("requested leave.","leave");
    case "PATCH /member-services/leave/:id": return toStudent(data.student,"Your leave for " + data.day + " was " + data.status.toLowerCase() + ".","/member-services?tab=leave");
    case "POST /member-services/waiting": return named("joined the waiting list.","waiting");
    case "POST /member-services/offer": return toStudent(data.allocatedStudentId,data.message,"/dashboard");
    case "POST /member-services/fees": return toStudent(data.student,"Your library fee payment has been recorded.","/member-services");
    case "DELETE /member-services/records/fees/:id": {
      const receipt = await Receipt.findById(params.id).select("student").lean();
      return receipt && toStudent(receipt.student,"Your fee receipt was cancelled. Check your fee record.","/member-services");
    }
    case "POST /students/register": return toAdmin((data.student?.fullName || "A student") + " registered at the library.","students");
    case "PATCH /admin/students/:id/status": return toStudent(params.id,"Your library account status is now " + body.accountStatus + ".","/profile");
    case "PATCH /admin/students/:id/aadhaar": return toStudent(params.id,"Your document verification status has been updated.","/profile");
    case "POST /attendance/check-in":
    case "POST /attendance/manual":
      if (!data.already) return toStudent(route.endsWith("/manual") ? body.student : actor, "Your attendance is marked for " + data.day + ".", "/attendance");
      break;
    case "PUT /attendance/closure":
      return {role:"student",broadcast:true,text:"Library attendance for " + body.day + (body.closed ? " is closed." : " has reopened."),url:"/attendance"};
    case "POST /attendance/corrections": return named("requested an attendance correction.","attendance");
    case "PATCH /attendance/corrections/:student/:day": return toStudent(params.student,"Your attendance correction was " + body.status.toLowerCase() + ".","/attendance");
    case "POST /exams/:id/questions": return named("asked for exam travel help.","exams");
    case "PUT /exams/:id/group": return named("updated exam centre details.","exams");
    case "PATCH /exams/:id/centre":
    case "PATCH /exams/:id/questions/:qid/answer": {
      const exam = await mongoose.model("StudentExam").findById(params.id).select("student").lean();
      return exam && toStudent(exam.student,params.qid ? "Reception replied to your exam travel question." : "Your exam centre was verified.","/my-exams");
    }
    case "POST /exams/:id/contact": {
      if(!["request","accept","decline"].includes(body.action)) return;
      const peer = await mongoose.model("StudentExam").findOne({_id:body.peer,"group.token":body.token}).select("student").lean();
      return peer && toStudent(peer.student,body.action==="request" ? "You have a travel group contact request." : "Your travel contact request was updated.","/my-exams");
    }
    case "POST /community/:kind":
      if(code===201) return toAdmin("A new "+({lost:"Lost & Found item",papers:"previous year paper",doubts:"study question"}[params.kind] || "community post")+" was published.","community");
      break;
    case "POST /community/doubts/:id/answers": {
      const post = await mongoose.model("CommunityPost").findById(params.id).select("owner").lean();
      return post && String(post.owner)!==String(actor) && toStudent(post.owner,"Your question has a new answer.","/community/doubts");
    }
    case "POST /feedback/":
    case "POST /feedback/reviews": if(code===201) return toAdmin("A new library review or feedback submission is waiting.","feedback"); break;
    case "POST /updates/notices": {
      const day=dateAt(Date.now());
      if(data.from<=day && data.through>=day) return {role:"student",broadcast:true,
        shift:["Students","Public"].includes(data.audience)?null:data.audience,
        text:"New library "+(data.kind||"notice").toLowerCase()+": "+data.title,url:"/dashboard/updates"};
      break;
    }
  }
}
module.exports = events;


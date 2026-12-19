const test = require("node:test");
const assert = require("node:assert/strict");
const {registerStudent} = require("./studentController");
const {dateAt} = require("../attendance/calendar");

const valid = {fullName:"Sample Student", mobile:"9000000001", parentMobile:"9000000002",
  email:"sample@example.invalid",password:"example-password",fatherName:"Father",motherName:"Mother",
  course:"Exams",joiningDate:dateAt(Date.now()),address:"Sample address",preferredShift:"24 Hours"};
const upload = [{buffer:Buffer.from("test")}];

async function submit(body,files={photo:upload,aadhaarDocument:upload}) {
  const res = {status(code){this.code=code;return this;},json(data){this.body=data;return this;}};
  await registerStudent({body,files},res);
  assert.equal(res.code,400);
  return res.body.message;
}
test("registration rejects the same student and guardian number in two formats", async()=>{
  assert.match(await submit({...valid,parentMobile:"+91 90000-00001"}), /different phone number/i);
});
test("both registration documents and all personal details are required", async()=>{
  for (const field of ["motherName","fatherName","course","address","password","joiningDate","parentMobile"]) {
    assert.ok(await submit({...valid,[field]:""}),field);
  }
  for (const files of [{photo:upload},{aadhaarDocument:upload}]) {
    assert.match(await submit(valid,files),/photo and Aadhaar/i);
  }
});

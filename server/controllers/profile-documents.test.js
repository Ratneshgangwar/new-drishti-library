const test = require("node:test");
const assert = require("node:assert/strict");
const Student = require("../models/Student");
const Seat = require("../models/Seat");
const {S3Client} = require("@aws-sdk/client-s3");
const {replaceAadhaar,readAadhaarSide} = require("./adminAadhaar");
const {viewMyAadhaar,getStudentProfile} = require("./studentController");
const {aadhaarStatus} = require("../utils/aadhaar");

const id = "000000000000000000000001";
const front = {url:"/uploads/original.pdf",verified:true};
const back = "students/LIBTEST/aadhaar/back.png";
const result = () => ({code:200,set(){return this;},status(code){this.code=code;return this;},json(data){this.data=data;return this;}});
function query(doc) {return {select(){return this;},lean:async()=>doc};}
function storage(t) {
  for (const [k,v] of Object.entries({R2_ENDPOINT:"https://storage.invalid",R2_BUCKET_NAME:"test",R2_ACCESS_KEY_ID:"test",R2_SECRET_ACCESS_KEY:"test"})) {
    const prev=process.env[k];process.env[k]=v;
    t.after(()=>{if(prev===undefined)delete process.env[k];else process.env[k]=prev;});
  }
  t.mock.method(S3Client.prototype,"send",async()=>({$metadata:{httpStatusCode:200}}));
}

test("admin replacement returns a preview of the saved side and preserves the other upload",async t=>{
  storage(t);
  const stored={studentId:"LIBTEST",aadhaarDocument:{...front},aadhaarBackKey:back};
  t.mock.method(Student,"findOne",filter=>{assert.equal(filter._id,id);return query(stored);});
  t.mock.method(Student,"findOneAndUpdate",(filter,update)=>{
    const before=structuredClone(stored);
    for(const [field,value] of Object.entries(update.$set)){
      if(field==="aadhaarBackKey")stored.aadhaarBackKey=value;
      else stored.aadhaarDocument[field.split(".")[1]]=value;
    }
    return query(before);
  });
  for(const [side,mimetype,extension] of [["back","image/png",".png"],["front","application/pdf",".pdf"]]){
    const previouslySaved=stored.aadhaarBackKey;
    const res=result();
    await replaceAadhaar({params:{side,id},file:{buffer:Buffer.from("fixture"),size:7,mimetype}},res);
    assert.equal(res.code,200);
    assert.equal(res.data.verified,false);
    assert.equal(res.data.side,side);
    assert.ok(new URL(res.data.url).pathname.endsWith(extension));
    const saved=result();
    await readAadhaarSide({params:{side,id}},saved);
    assert.equal(new URL(saved.data.url).pathname,new URL(res.data.url).pathname);
    if(side==="back") assert.equal(stored.aadhaarDocument.url,front.url);
    else assert.equal(stored.aadhaarBackKey,previouslySaved);
  }
});

test("own profile lists pending sides without exposing private object keys or signed links",async t=>{
  const student={_id:id,role:"student",aadhaarDocument:{...front,verified:false},aadhaarBackKey:back};
  t.mock.method(Student,"findById",target=>{assert.equal(target,id);return query(student);});
  t.mock.method(Seat,"findOne",()=>query(null));
  t.mock.method(require("../memberServices/ledger"),"ledger",async()=>[]);
  const res=result();
  await getStudentProfile({user:{id}},res);
  assert.equal(res.code,200);
  assert.deepEqual(res.data.student.aadhaarDocument,{uploaded:true,verified:false,frontUploaded:true,backUploaded:true});
  assert.equal(res.data.student.aadhaarBackKey,undefined);
  assert.equal(JSON.stringify(res.data).includes(back),false);
  assert.equal(aadhaarStatus(front).backUploaded,false);
});

test("only the verified student's own requested side opens, including legacy front links",async t=>{
  storage(t);
  const student={aadhaarDocument:{...front},aadhaarBackKey:back,accountStatus:"active"};
  t.mock.method(Student,"findOne",filter=>{
    assert.deepEqual(filter,{_id:id,role:"student"});
    return query(student);
  });
  async function open(side){
    const res=result();
    await viewMyAadhaar({user:{id},query:{side,id:"someone-else"}},res);
    return res;
  }
  assert.equal((await open()).data.url,front.url);
  assert.ok(new URL((await open("back")).data.url).pathname.endsWith("/"+back));
  student.aadhaarDocument.verified=false;
  assert.equal((await open("back")).code,403);
  student.aadhaarDocument.verified=true;student.aadhaarBackKey="";
  assert.equal((await open("back")).code,404);
  assert.equal((await open("unknown")).code,400);
  student.accountStatus="blocked";
  assert.equal((await open("front")).code,403);
});

test("student cannot replace a saved photo, including legacy and R2-only records",async t=>{
  const {updateProfilePhoto}=require("./studentController");
  let photo;
  t.mock.method(Student,"findById",()=>query({_id:id,photo}));
  for(photo of [{url:"/uploads/first.jpg"},{publicId:"students/LIBTEST/photo/first.jpg"}]){
    const res=result();
    await updateProfilePhoto({user:{id},file:{buffer:Buffer.from("replacement")}},res);
    assert.equal(res.code,409);
  }
});

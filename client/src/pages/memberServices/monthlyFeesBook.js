const byName = new Intl.Collator("en-IN", {sensitivity:"base",numeric:true});
const compare = (a,b) => byName.compare(a.name,b.name) || byName.compare(a.id,b.id);
const fmt = '"₹"#,##0.00';
const day = ms => Math.floor(ms / 86400000) + 25569;
const paidDay = d => d ? day(Date.parse(d) + 19800000) : null;
const periodDay = d => d ? day(Date.parse(d + "T00:00:00Z")) : null;

export function monthlyFeesBook(X, {month,students,receipts}) {
  const book = X.utils.book_new();
  function sheet(name, rows, widths, formats={}, filter=false) {
    const ws=X.utils.aoa_to_sheet(rows);
    ws["!cols"]=widths.map(wch=>({wch}));
    if(filter) ws["!autofilter"]={ref:ws["!ref"]};
    for(let r=1;r<rows.length;r++) for(const [c,format] of Object.entries(formats)){
      const cell=ws[X.utils.encode_cell({r,c:Number(c)})];
      if(cell?.t==="n")cell.z=format;
    }
    X.utils.book_append_sheet(book,ws,name);
  }
  const people = new Map();
  function addPerson(key,id,name){
    const person={id,name,valid:0,voids:0,total:0};
    people.set(key,person);
    return person;
  }
  for(const s of students) addPerson(s._id,s.studentId,s.fullName);
  const modes=new Map([["Cash",0],["UPI",0]]);
  let total=0, voidTotal=0, valid=0;
  const register=receipts.map(r=>{
    const key=r.student || r.libraryId || r._id;
    const p=people.get(key) || addPerson(key,r.libraryId || "",r.name || "Former student");
    if(!Number.isSafeInteger(r.amountPaise))throw Error("Invalid amount on receipt NDL-"+r._id.toUpperCase());
    const amount=r.amountPaise, mode=r.mode || "Unspecified";
    if(r.voidedAt){p.voids++;voidTotal+=amount;}
    else {p.valid++;p.total+=amount;valid++;total+=amount;modes.set(mode,(modes.get(mode)||0)+amount);}
    return {name:r.name || p.name,id:r.libraryId || p.id,r};
  }).sort((a,b)=>compare(a,b)||a.r.createdAt.localeCompare(b.r.createdAt)||a.r._id.localeCompare(b.r._id));
  const sorted=[...people.values()].sort(compare);
  sheet("Monthly summary",[
    ["Payment month (IST)",month],["Valid receipts",valid],["Paying students",sorted.filter(p=>p.valid).length],
    ["Cancelled receipts",receipts.length-valid],["Cancelled amount (excluded)",voidTotal/100],
    ["Total collected (INR)",total/100],[],["Payment mode","Collected (INR)"],
    ...[...modes].map(([mode,p])=>[mode,p/100])
  ],[34,22]);
  const summary=book.Sheets["Monthly summary"];
  for(const addr of ["B5","B6",...[...modes.keys()].map((_,i)=>"B"+(9+i))])summary[addr].z=fmt;
  sheet("Receipt register",[
    ["Student name","Library ID","Receipt number","Payment date (IST)","Payment mode","Fees from","Fees through","Receipt amount","Collected amount","Status","Received by","Cancelled on (IST)","Cancellation reason"],
    ...register.map(({name,id,r})=>[name,id,"NDL-"+r._id.toUpperCase(),paidDay(r.createdAt),r.mode,
      periodDay(r.from),periodDay(r.through),r.amountPaise/100,r.voidedAt?0:r.amountPaise/100,
      r.voidedAt?"Cancelled":"Valid",r.receivedBy?.fullName || "",paidDay(r.voidedAt),r.voidReason || ""])
  ],[26,16,32,21,16,16,16,18,19,14,24,21,38],{3:"dd-mmm-yyyy",5:"dd-mmm-yyyy",6:"dd-mmm-yyyy",7:fmt,8:fmt,11:"dd-mmm-yyyy"},true);
  sheet("Student totals",[
    ["Student name","Library ID","Valid receipts","Cancelled receipts","Total paid (INR)"],
    ...sorted.map(p=>[p.name,p.id,p.valid,p.voids,p.total/100])
  ],[28,16,18,20,22],{4:fmt},true);
  return book;
}

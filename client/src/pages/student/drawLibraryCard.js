// Measure and wrap before sizing the canvas, including addresses without spaces.
function lines(ctx, value, width) {
  const result = [];
  let line = "";
  for (const word of String(value || "Not provided").trim().split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width <= width) { line = next; continue; }
    if (line) result.push(line);
    line = "";
    const chars = typeof Intl.Segmenter === "function"
      ? Array.from(new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(word), s => s.segment)
      : Array.from(word);
    for (const ch of chars) {
      if (line && ctx.measureText(line + ch).width > width) { result.push(line); line = ""; }
      line += ch;
    }
  }
  if (line) result.push(line);
  return result;
}
export async function drawLibraryCard(student, logo, portrait) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = (size, weight=500) => { ctx.font = weight+" "+size+"px system-ui, sans-serif"; };
  const fields = [
    ["Library ID",student.studentId || "Not issued",32,190],
    ["Seat",student.seat?.seatNumber || "Not assigned",242,170],
    ["Study timing",student.preferredShift || "Not set",432,256],
    ["Father's name",student.fatherName,32,656],["Address",student.address,32,656],
  ];
  font(29,700);
  const name = lines(ctx,student.fullName,532);
  let top = 100 + Math.max(92,30 + name.length*37) + 24;
  const separator = top;
  top += 22;
  font(19,600);
  const rows = fields.map(([label,value,x,width])=>({label,x,text:lines(ctx,value,width)}));
  for(const row of rows.slice(0,3)) row.y=top;
  top += 41 + Math.max(...rows.slice(0,3).map(row=>row.text.length))*26;
  for(const row of rows.slice(3)){row.y=top;top+=36+row.text.length*26;}
  canvas.width=1440;canvas.height=Math.ceil(top+14)*2;
  ctx.scale(2,2);ctx.textBaseline="top";
  ctx.fillStyle="#f3f9f5";ctx.fillRect(0,0,720,canvas.height/2);
  ctx.fillStyle="#184e42";ctx.fillRect(0,0,720,75);
  if(logo)ctx.drawImage(logo,30,12,51,51);
  ctx.fillStyle="#fff";font(25,700);ctx.fillText("New Drishti Library",logo?96:32,21);
  ctx.save();ctx.beginPath();ctx.arc(77,145,45,0,2*Math.PI);ctx.clip();
  ctx.fillStyle="#d3e8db";ctx.fillRect(32,100,90,90);
  if(portrait){const size=Math.min(portrait.naturalWidth,portrait.naturalHeight);ctx.drawImage(portrait,(portrait.naturalWidth-size)/2,(portrait.naturalHeight-size)/2,size,size,32,100,90,90);}
  else {font(32,700);ctx.fillStyle="#245649";ctx.textAlign="center";ctx.fillText(Array.from(student.fullName||"S")[0],77,125);}
  ctx.restore();
  font(15);ctx.fillStyle="#49665a";ctx.fillText("Student member",144,101);
  font(29,700);ctx.fillStyle="#193e33";name.forEach((part,i)=>ctx.fillText(part,144,129+i*37));
  ctx.fillStyle="#c4dbce";ctx.fillRect(32,separator,656,1);
  for(const row of rows){font(15);ctx.fillStyle="#4a6559";ctx.fillText(row.label,row.x,row.y);
    font(19,600);ctx.fillStyle="#183d32";row.text.forEach((part,i)=>ctx.fillText(part,row.x,row.y+23+i*26));}
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Image export failed.")),"image/png"));
}

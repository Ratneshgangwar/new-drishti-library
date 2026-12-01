import { useState } from "react";

export default function ExamRoster({ students, onViewStudent, save, busy }) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(new Set());
  const query = search.trim().toLocaleLowerCase();
  const groups = new Map();

  for (const entry of students) {
    if (!groups.has(entry.examKey)) groups.set(entry.examKey, {name:entry.examName, rows:[], visible:[]});
    const group = groups.get(entry.examKey);
    group.rows.push(entry);
    if ([entry.name,entry.libraryId].some(v=>v.toLocaleLowerCase().includes(query))) group.visible.push(entry);
  }
  const matches = [...groups].filter(([,g])=>g.visible.length);
  const allOpen = matches.length > 0 && matches.every(([key])=>expanded.has(key));
  function toggle(key) {
    setExpanded(previous=>{
      const next=new Set(previous);
      if(next.has(key))next.delete(key);else next.add(key);
      return next;
    });
  }
  return <section className="eh-roster">
    <h3>Students ke bataye hue exams</h3>
    <div className="eh-roster-tools">
      <label>Student name or LIB ID<input type="search" placeholder="Naam ya LIB00001" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      {!query&&matches.length>0&&<button type="button" aria-expanded={allOpen} onClick={()=>setExpanded(allOpen?new Set():new Set(matches.map(([key])=>key)))}>{allOpen?"Close all details":"Sabki details kholein"}</button>}
    </div>
    {!matches.length&&<p>{query?"Koi matching student nahi mila.":"Abhi kisi student ne exam add nahi kiya."}</p>}
    {matches.map(([key,g])=>{
      const open=Boolean(query)||expanded.has(key);
      const registered=g.rows.filter(r=>r.registration==="Registered").length;
      return <article key={key}><h4>{g.name}</h4>
        <p>Form bhara: {registered} · Taiyari: {g.rows.length-registered}</p>
        {!query&&<button type="button" aria-expanded={open} onClick={()=>toggle(key)}>{open?"Details band karein":"Students dekhein ("+g.rows.length+")"}</button>}
        {open&&<ul className="eh-roster-list">{g.visible.map(r=><li key={r.id}>
          <div><strong>{r.name}</strong> · {r.libraryId}<br/>{r.registration==="Registered"?"Form bhara":"Taiyari"} · {r.date||"Exam date pending"}
          <br/>Seat: {r.seat||"Unassigned"} · Timing: {r.shift||"Pending"}</div>
          <button type="button" onClick={()=>onViewStudent(r.student)}>View full profile</button>
          <button type="button" disabled={busy} onClick={()=>window.confirm("Delete " + r.examName + " for " + r.name + " (" + r.libraryId + ")? Their travel membership, shared contacts and questions for this exam will also be removed.") && save("delete","/"+r.id)}>Delete exam entry</button>
        </li>)}</ul>}
      </article>;
    })}
  </section>;
}

import {useState} from "react";
import "./admin-notices.css";

const feedTypes = {changes:"Seat / shift change", seat:"Seat request", leave:"Leave", issues:"Seat issue"};
const dayFormat = new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});

function PublishForm({shifts,busy,act}) {
  const [from,setFrom]=useState("");
  async function publish(event) {
    event.preventDefault();
    const form=event.currentTarget;
    if(await act("post","/notices",Object.fromEntries(new FormData(form)))) {
      form.reset(); setFrom(""); form.closest("details").open=false;
    }
  }
  return <details className="an-section"><summary>Publish a notice or offer</summary>
    <form onSubmit={publish} className="an-form">
      <fieldset><legend>Audience &amp; type</legend><label>Type<select name="kind"><option>Notice</option><option>Offer</option></select></label>
      <label>Who can see it?<select name="audience">{["Public","Students",...shifts].map(x=><option key={x}>{x}</option>)}</select></label>
      </fieldset><fieldset><legend>Notice content</legend><label className="an-wide">Title<input required name="title" maxLength={100}/></label>
      <label className="an-wide">Message<textarea required name="message" maxLength={600} rows={3}/></label>
      </fieldset><fieldset><legend>Display dates</legend><label>From (IST)<input required name="from" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>Through (IST)<input required name="through" type="date" min={from || undefined}/></label>
      </fieldset><div className="an-wide an-publish-action"><button disabled={busy}>Publish to board</button></div>
    </form>
  </details>;
}
function Feed({rows,busy,act}) {
 const [ndClearMessage,setClearMessage]=useState("");

  const [limit,setLimit]=useState(5);
  return <details className="an-section"><summary>Student feed updates ({rows.length})</summary>
    <div className="an-body">
      <p>Removing an update clears the dashboard entry. The original request stays in its own section.</p>
      {!rows.length && <p>No recent updates.</p>}
      {rows.slice(0,limit).map(u=><article className="an-row" key={u.type+u.id}>
        <div><strong>{[u.name,u.libraryId].filter(Boolean).join(" · ") || "Student"}</strong>
          <p>{[feedTypes[u.type] || u.type,u.detail,u.status,dayFormat.format(new Date(u.at))].filter(Boolean).join(" · ")}</p></div>
        <button className="an-danger" disabled={busy} onClick={()=>window.confirm("Remove this entry from the student dashboard?") && act("delete","/feed/"+u.type+"/"+u.id,{status:u.status})}>Remove update</button>
      </article>)}
      {rows.length>limit && <button type="button" className="an-light" onClick={()=>setLimit(n=>n+5)}>Show more</button>}
      <details><summary>Clear older updates</summary><form className="an-clear" onSubmit={async e=>{
   e.preventDefault();
   const through=new FormData(e.currentTarget).get("through");
   if(!window.confirm("Clear feed entries through "+through+", including that date (India time)?"))return;
   setClearMessage("");
   const result=await act("post","/feed/clear",{through});
   if(result && Number.isInteger(result.cleared)) setClearMessage(result.cleared ? result.cleared+" feed entries cleared." : "No visible entries matched this date range.");
   else setClearMessage("Clear could not be confirmed. Check the error above and refresh.");
 }}>
   <label>Clear entries through (IST)<input required type="date" name="through"/></label>
   <button type="submit" className="an-danger" disabled={busy}>{busy?"Working…":"Clear older updates"}</button>
   <span role="status">{ndClearMessage}</span>
 </form></details>
    </div>
  </details>;
}
export default function AdminNoticePanel({data,error,busy,act,retry}) {
  if(!data)return <div className="an-panel">{error ? <p role="alert">{error} <button onClick={retry}>Retry</button></p> : <p role="status">Loading…</p>}</div>;
  return <div className="an-panel">
    {error && <p role="alert">{error}</p>}
    <section className="an-section an-body"><h3>Pending seat and shift changes ({data.changes.length})</h3>
      {!data.changes.length && <p>No pending change requests.</p>}
      {data.changes.map(c=><article className="an-row" key={c._id}>
        <div><strong>{[c.student?.fullName,c.student?.studentId].filter(Boolean).join(" · ") || "Student"}</strong>
          <p>{c.targetSeat ? c.seatNumber+" → "+c.targetSeatNumber+" · "+c.requested : c.seatNumber+" · "+c.previous+" → "+c.requested}</p></div>
        <div className="an-actions">
          <button disabled={busy} onClick={()=>act("patch","/changes/"+c._id,{status:"Approved"})}>Approve</button>
          <button className="an-light" disabled={busy} onClick={()=>act("patch","/changes/"+c._id,{status:"Rejected"})}>Reject</button>
          <button className="an-danger" disabled={busy} onClick={()=>window.confirm("Delete this pending request for "+(c.student?.studentId || "this student")+"?") && act("delete","/changes/"+c._id)}>Delete request</button>
        </div>
      </article>)}
    </section>
    <PublishForm shifts={data.shifts} busy={busy} act={act}/>
    <section className="an-section an-body"><h3>Notices &amp; offers ({data.notices.length})</h3>
      {!data.notices.length && <p>No notices or offers.</p>}
      {data.notices.map(n=><article key={n._id} className="an-row">
        <div><strong>{n.title}</strong><p>{[n.kind,n.audience,n.from+" – "+n.through,n.archived && "Archived"].filter(Boolean).join(" · ")}</p></div>
        <div className="an-actions">
          {!n.archived && <button className="an-light" disabled={busy} onClick={()=>act("patch","/notices/"+n._id+"/archive")}>Remove from board</button>}
          <button disabled={busy} className="an-danger" onClick={()=>window.confirm('Permanently delete "'+n.title+'"?') && act("delete","/notices/"+n._id)}>Delete permanently</button>
        </div>
      </article>)}
    </section>
    <Feed rows={data.feed || []} busy={busy} act={act}/>
  </div>;
}

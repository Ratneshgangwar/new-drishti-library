import {DueSlip} from "./FeeRenewals";
import {ReceiptList, ReceiptView} from "./FeeReceipts";
import { useState } from "react";
import adminApi from "../../services/adminApi";
import "./monthlyDesk.css";
import "./profileAccounts.css";

const auth = () => ({Authorization:"Bearer "+localStorage.getItem("library_admin_token")});

export default function ProfileAccounts({student,reload,documentsOnly=false}) {
  const [receipt,setReceipt] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const cycle = student.feeCycle;
  const [requestId,setRequestId] = useState(() => crypto.randomUUID());

  const rate = student.monthlyFeePaise;
  const amount = (cycle?.remaining || rate || 0)/100;
  const periods = student.feePeriods || [];
  const path = "/member-services/admin/students/"+student._id;
  async function submit(e,upload=false) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (upload) {
        const side = data.get("side");
        data.delete("side");
        await adminApi.put("/admin/students/"+student._id+"/aadhaar/"+side,data,{
          headers:{...auth(),"Content-Type":"multipart/form-data"},timeout:90000
        });
      } else if (data.has("joiningDate")) {
        if (student.joiningDate && student.joiningDate !== data.get("joiningDate") && !window.confirm("Recalculate future fee periods using this joining date? Existing receipts keep their original dates.")) return;
        await adminApi.put(path+"/fee-settings",{joiningDate:data.get("joiningDate"),amount:data.get("rate"),previousDate:student.joiningDate,previousRate:rate},{headers:auth()});
      } else {
        const fields = Object.fromEntries(data);
        if (!window.confirm("Record full monthly fees of ₹"+fields.amount+" for "+student.fullName+" ("+cycle.from+" to "+cycle.through+")?")) return;
        await adminApi.post("/member-services/fees",{...fields,from:cycle.from,through:cycle.through,student:student._id,requestId},{headers:auth()});
      }
      window.dispatchEvent(new Event("library-fees-changed"));
      await reload();
    } catch (err) {
      setError(err.response?.data?.message || "Could not confirm the update. Check the profile before retrying.");
    } finally {setBusy(false);}
  }
  if (documentsOnly) return <><section className="profile-account"><details><summary>Manage Aadhaar documents</summary>
      {student.aadhaarDocument?.backUrl && <a href={student.aadhaarDocument.backUrl} target="_blank" rel="noreferrer">View back document</a>}
      <form onSubmit={e=>submit(e,true)}><fieldset disabled={busy}>
        <label>Document side<select name="side" defaultValue="back"><option value="back">Back</option><option value="front">Front / original document</option></select></label>
        <label>New document (up to 5 MB)<input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" name="aadhaarDocument"/></label>
        <button>Save selected side</button>
      </fieldset></form></details></section>{error && <p role="alert">{error}</p>}</>;
  const setup = !student.joiningDate || !rate;
  const count = student.feeReceipts?.length || 0;
  const canCollect = !setup && ["Paid","Due","Unpaid"].includes(cycle?.status);
  const date = value => new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));
  const money = value => "₹"+value.toLocaleString("en-IN");
  const settingsForm = <form onSubmit={submit}><fieldset disabled={busy} className="desk-fields">
    <label>Library joining date<input required type="date" name="joiningDate" defaultValue={student.joiningDate || ""}/></label>
    <label>Monthly fee (₹)<input required type="number" inputMode="decimal" placeholder="Enter amount" min=".01" max="9999999.99" step=".01" name="rate" defaultValue={rate ? rate/100 : ""}/></label>
    <button type="submit">{busy ? "Saving…" : "Save fee settings"}</button>
  </fieldset></form>;
  return <section className="monthly-desk" aria-label="Monthly fees">
    <header className="desk-head">
      <div><h3>Monthly fees</h3><p>{setup ? "Set the joining date and fee to start monthly billing." : "Joined "+date(student.joiningDate)+" · "+money(rate/100)+" per month"}</p></div>
      <span className="desk-status" data-status={setup?"Setup":cycle?.status}>{setup ? "Setup needed" : cycle?.status}</span>
    </header>
    <div className="desk-body">
      {setup ? settingsForm : <>
        {canCollect && <form onSubmit={submit} onChange={()=>setRequestId(crypto.randomUUID())}>
          <div className="desk-period"><div><small>Amount to collect</small><strong>{money(amount)}</strong></div>
          <div><small>{cycle.days>0 ? "Upcoming fee period" : "Fee period"}</small><b>{date(cycle.from)} – {date(cycle.through)}</b></div></div>
          <input name="amount" type="hidden" value={amount}/>
          <fieldset disabled={busy} className="desk-fields desk-payment">
            <label>Payment mode<select name="mode"><option>Cash</option><option>UPI</option></select></label>
            <button type="submit">{cycle.days>0 ? "Record advance payment" : "Record payment"}</button>
          </fieldset></form>}
        {cycle?.status==="Review existing coverage" && <p role="status">Review the overlapping receipt dates before recording a payment.</p>}
        <DueSlip student={student}/>
        <details><summary>Edit fee settings</summary>{settingsForm}</details>
      </>}
      {periods.length>0 && <details><summary>Payment coverage</summary><ul className="fee-periods">{periods.map(p=><li key={p.from}>
        <strong>{date(p.from)} – {date(p.through)}</strong><small>Received {money(p.paid/100)} · Balance {money(p.due/100)}</small></li>)}</ul></details>}
      {count ? <details><summary>Receipts <span>({count})</span></summary>
        <ReceiptList rows={student.feeReceipts || []} onOpen={setReceipt} busy={busy} act={async (method,url,body)=>{
          setBusy(true); setError("");
          try { await adminApi.request({method,url:"/member-services"+url,data:body,headers:auth()});window.dispatchEvent(new Event("library-fees-changed"));await reload(); }
          catch(err){setError(err.response?.data?.message || "Could not cancel receipt.");} finally{setBusy(false);}
        }}/>
        {receipt && <ReceiptView r={receipt} close={()=>setReceipt(null)}/>}
      </details> : <div className="desk-empty"><strong>Receipts</strong><span>No payments recorded yet</span></div>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>;
}

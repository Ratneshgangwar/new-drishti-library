import {DueSlip} from "./FeeRenewals";
import {ReceiptList, ReceiptView} from "./FeeReceipts";
import { useState } from "react";
import adminApi from "../../services/adminApi";
import "./monthlyDesk.css";
import "./profileAccounts.css";

const auth = () => ({Authorization:"Bearer "+localStorage.getItem("library_admin_token")});

export default function ProfileAccounts({student,reload}) {
  const [receipt,setReceipt] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const cycle = student.feeCycle;
  const [requestId,setRequestId] = useState(() => crypto.randomUUID());

  const [mode,setMode] = useState("Cash");
  const rate = student.monthlyFeePaise;
  const amount = (cycle?.maxPayment || 0)/100;
  const periods = student.feePeriods || [];
  const path = "/member-services/admin/students/"+student._id;
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (data.has("joiningDate")) {
        if (student.joiningDate && student.joiningDate !== data.get("joiningDate") && !window.confirm("Recalculate future fee periods using this joining date? Existing receipts keep their original dates.")) return;
        await adminApi.put(path+"/fee-settings",{joiningDate:data.get("joiningDate"),amount:data.get("rate"),previousDate:student.joiningDate,previousRate:rate},{headers:auth()});
      } else {
        const fields = Object.fromEntries(data);
        if (!window.confirm("Record payment of ₹"+fields.amount+" for "+student.fullName+" starting with the period from "+cycle.from+"?")) return;
        const {data:issued} = await adminApi.post("/member-services/fees",{...fields,expectedBalance:cycle.maxPayment,from:cycle.from,through:cycle.through,student:student._id,requestId},{headers:auth()});
        setReceipt(issued);
        setRequestId(crypto.randomUUID());
      }
      window.dispatchEvent(new Event("library-fees-changed"));
      await reload(student._id);
    } catch (err) {
      setError(err.response?.data?.message || "Could not confirm the update. Check the profile before retrying.");
    } finally {setBusy(false);}
  }
  const setup = !student.joiningDate || !rate;
  const count = student.feeReceipts?.length || 0;
  const received = periods.reduce((total, p) => total + p.paid, 0);
  const canCollect = !setup && amount > 0 && ["Paid","Due","Unpaid"].includes(cycle?.status);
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
      {(!setup || count > 0) && <dl className="desk-totals">
        <div><dt>Total paid</dt><dd>{money(received/100)}</dd></div>
        {Number.isFinite(cycle?.totalDue) && (!setup || cycle.totalDue > 0) && <div><dt>Outstanding balance</dt><dd>{money(cycle.totalDue/100)}</dd></div>}
      </dl>}
      {setup ? settingsForm : <>
        {canCollect && <form key={cycle.from+"/"+amount} onSubmit={submit} onChange={()=>setRequestId(crypto.randomUUID())}>
          <div className="desk-period"><div><small>{cycle.days>0 ? "Available for advance payment" : "Available to collect"}</small><strong>{money(amount)}</strong></div>
          <div><small>{cycle.days>0 ? "Upcoming fee period" : "Fee period"}</small><b>{date(cycle.from)} – {date(cycle.through)}</b></div></div>

          <fieldset disabled={busy} className="desk-fields desk-payment">
            <label>Amount received (₹)<input name="amount" type="number" min=".01" step=".01" max={amount} defaultValue={amount} required/></label>
            <label>Payment mode<select name="mode" value={mode} onChange={e=>setMode(e.target.value)}><option>Cash</option><option>UPI</option></select></label>
            {mode === "UPI" && <label>Bank UTR (optional)<input name="upiReference" inputMode="numeric" pattern="[0-9]{12}" maxLength={12}/></label>}
            <button type="submit">{cycle.days>0 ? "Record advance payment" : "Record payment"}</button>
          </fieldset><small className="desk-hint">Applied to the oldest outstanding period first.</small></form>}
        {cycle?.status==="Review existing coverage" && <p role="status">Review the overlapping receipt dates before recording a payment.</p>}
        <DueSlip student={student}/>
        <details><summary>Edit fee settings</summary>{settingsForm}</details>
      </>}
      {periods.length>0 && <details><summary>Payment coverage</summary><ul className="fee-periods">{periods.map(p=><li key={p.from}>
        <strong>{date(p.from)} – {date(p.through)}</strong><small>Received {money(p.paid/100)} · Balance {money(p.due/100)}</small></li>)}</ul></details>}
      {count ? <details><summary>Receipts <span>({count})</span></summary>
        <ReceiptList rows={student.feeReceipts || []} onOpen={setReceipt} busy={busy} act={async (method,url,body)=>{
          setBusy(true); setError("");
          try { await adminApi.request({method,url:"/member-services"+url,data:body,headers:auth()});window.dispatchEvent(new Event("library-fees-changed"));await reload(student._id); }
          catch(err){setError(err.response?.data?.message || "Could not cancel receipt.");} finally{setBusy(false);}
        }}/>

      </details> : <div className="desk-empty"><strong>Receipts</strong><span>No payments recorded yet</span></div>}
      {receipt && <ReceiptView r={receipt} close={()=>setReceipt(null)}/>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>;
}

import {useState} from "react";
import adminApi from "../../services/adminApi";
import {monthlyFeesBook} from "./monthlyFeesBook";
export default function MonthlyFeesExport({today}) {
  const [month,setMonth]=useState(today.slice(0,7));
  const [busy,setBusy]=useState(false), [status,setStatus]=useState("");
  async function download(){
    if(busy || !month)return;
    setBusy(true);setStatus("");
    try{
      const [{data},X]=await Promise.all([adminApi.get("/member-services/admin/monthly-fees",{
        params:{month},headers:{Authorization:"Bearer "+localStorage.getItem("library_admin_token")}
      }),import("xlsx")]);
      X.writeFile(monthlyFeesBook(X,data),"New-Drishti-Fees-"+data.month+".xlsx");
      setStatus(data.receipts.length ? "Excel report prepared." : "Report prepared. No receipts were recorded in this month.");
    }catch(e){setStatus(e.response?.data?.message || e.message || "Could not download report. Try again.");}
    finally{setBusy(false);}
  }
  return <section className="fee-paper fee-report" aria-label="Monthly fee report">
    <h3>Monthly fee report</h3>
    <p>Download the student totals and receipts for the selected month.</p>
    <div className="fee-report-controls"><label>Payment month (IST)<input type="month" value={month} max={today.slice(0,7)} disabled={busy}
      onChange={e=>{setMonth(e.target.value);setStatus("");}} /></label>
    <button type="button" disabled={busy || !month || month>today.slice(0,7)} onClick={download}>
      {busy?"Preparing report…":"Download Excel"}
    </button></div>
    {status && <small role="status">{status}</small>}
  </section>;
}

import {useState} from "react";
import adminApi from "../../services/adminApi";
import {monthlyFeesBook} from "./monthlyFeesBook";
export default function MonthlyFeesExport({today}) {
  const [month,setMonth]=useState(today.slice(0,7));
  const [busy,setBusy]=useState(false), [status,setStatus]=useState("");
  async function downloadRemaining() {
    if (busy) return;
    setBusy(true); setStatus("");
    try {
      const [{data}, X] = await Promise.all([
        adminApi.get("/member-services/admin", {params:{section:"fees"}, headers:{Authorization:"Bearer "+localStorage.getItem("library_admin_token")}}),
        import("xlsx")
      ]);
      const owing = data.students.filter(s => s.feeCycle?.totalDue > 0)
        .sort((a,b) => a.fullName.localeCompare(b.fullName));
      const rows = owing.map(s => [s.fullName,s.studentId,s.feeCycle.monthsDue,s.feeCycle.totalDue / 100]);
      const total = owing.reduce((sum,s) => sum + s.feeCycle.totalDue,0);
      const sheet = X.utils.aoa_to_sheet([["As of",data.today],["Student","Student ID","Periods outstanding","Balance (INR)"],...rows,["Total","","",total / 100]]);
      sheet["!cols"] = [{wch:30},{wch:16},{wch:22},{wch:18}];
      const book = X.utils.book_new();
      X.utils.book_append_sheet(book,sheet,"Outstanding fees");
      X.writeFile(book,"Remaining-fees-"+data.today+".xlsx");
      setStatus(owing.length ? "Remaining fees report prepared." : "No outstanding balances.");
    } catch (e) { setStatus(e.response?.data?.message || "Could not download outstanding balances."); }
    finally { setBusy(false); }
  }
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
    <section className="outstanding-export"><h3>Remaining fees</h3><p>Current balances for students with unpaid or partly paid fees.</p><button type="button" disabled={busy} onClick={downloadRemaining}>Download remaining fees (.xlsx)</button></section>
    {status && <small role="status">{status}</small>}
  </section>;
}

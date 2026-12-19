import "./feeWorkspace.css";
import {useState} from "react";
import FeeRenewals from "./FeeRenewals";
import MonthlyFeesExport from "./MonthlyFeesExport";
import {LibraryQr, AdminUpi} from "./DirectUpi";

const views = {students:"Student fees", qr:"Payment QR", verify:"Verify payments", report:"Monthly report"};

export default function AdminFees({data,act,busy,request,reload,onViewStudent}) {
  const [view,setView] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const target = params.get("view");
    if (params.get("panel") === "fees") {
      if (Object.hasOwn(views,target)) return target;
      if (data.upi?.pending?.length) return "verify";
    }
    return "students";
  });
  return <div className="fee-workspace">
    <nav className="fee-view-nav" aria-label="Fee management">
      {Object.entries(views).map(([key,label])=><button type="button" key={key} aria-pressed={view===key}
        onClick={()=>setView(key)}><span>{label}</span>
        {key==="verify" && data.upi?.pending?.length>0 && <b>{data.upi.pending.length===50 ? "50+" : data.upi.pending.length}</b>}
      </button>)}
    </nav>
    {view==="students" && <FeeRenewals students={data.students} onViewStudent={onViewStudent}/>}
    {view==="report" && <MonthlyFeesExport today={data.today}/>}
    {(view==="verify" || view==="qr") && !data.upi && <p role="alert">UPI settings could not be loaded. Refresh to try again.</p>}
    {view==="verify" && data.upi && <AdminUpi data={data.upi} act={act} busy={busy}/>}
    {view==="qr" && data.upi && <LibraryQr current={data.upi.settings} request={request} reload={reload}/>}
  </div>;
}

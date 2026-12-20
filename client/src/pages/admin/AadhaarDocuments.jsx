import {useState} from "react";
import adminApi from "../../services/adminApi";

const sides = [
  {side:"front", field:"url", label:"Front / original",title:"Aadhaar front / original",openLabel:"Open front / original"},
  {side:"back", field:"backUrl", label:"Back",title:"Aadhaar back",openLabel:"Open back"}
];
const auth = () => ({headers:{Authorization:"Bearer "+localStorage.getItem("library_admin_token")}});
function documentUrl(raw) {
  if (!raw) return "";
  try {
    const base = new URL(adminApi.defaults.baseURL,window.location.origin);
    const url = new URL(raw,base.origin);
    return ["http:","https:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
}

export default function AadhaarDocuments({student,onChange,onVerify}) {
  const doc = student.aadhaarDocument || {};
  const base = "/admin/students/"+student._id+"/aadhaar";
  const [busy,setBusy] = useState("");
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [fallback,setFallback] = useState(null);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (busy) return;
    const body = new FormData(form);
    const side = body.get("side");
    body.delete("side");
    setBusy("upload");setError("");setMessage("");setFallback(null);
    try {
      const {data} = await adminApi.put(base+"/"+side,body,{
        headers:{...auth().headers,"Content-Type":"multipart/form-data"},timeout:90000
      });
      if (!data.success || data.side!==side || !data.url) throw Error();
      onChange({[side==="back" ? "backUrl" : "url"]:data.url, verified:false});
      form.elements.aadhaarDocument.value = "";
      setMessage(side==="back" ? "Back document saved." : "Front / original document saved.");
    } catch(err) {
      setError(err.response?.data?.message || "Could not confirm the upload. Reopen the profile to check.");
    } finally {setBusy("");}
  }

  async function openFile({side,field,label}) {
    // Create the tab during the click, then fetch a fresh short-lived link.
    const tab = window.open("about:blank","_blank");
    if (tab) tab.opener = null;
    setBusy(side);setError("");setFallback(null);
    try {
      const {data} = await adminApi.get(base+"/"+side,auth());
      const url = documentUrl(data.url);
      if (!url) throw Error();
      onChange({[field]:url});
      if (tab && !tab.closed) tab.location.replace(url);
      else setFallback({url,label});
    } catch(err) {
      tab?.close();
      setError(err.response?.data?.message || "Could not open the document. Please retry.");
    } finally {setBusy("");}
  }

  async function changeVerification() {
    setBusy("verify");setError("");setMessage("");
    try {
      const {data} = await adminApi.patch(base,{verified:!doc.verified},auth());
      if (!data.success) throw Error();
      onChange({verified:data.student.aadhaarDocument.verified});
      await onVerify();
    } catch(err) {
      setError(err.response?.data?.message || "Could not update verification.");
    } finally {setBusy("");}
  }

  return <>
    {sides.map(item=>{
      const url = documentUrl(doc[item.field]);
      const pdf = url && new URL(url).pathname.toLowerCase().endsWith(".pdf");
      return <div key={item.side} className="admin-document-detail-card">
        <div className="admin-document-detail-heading"><strong>{item.title}</strong></div>
        {url ? <>
          {pdf ? <object className="admin-aadhaar-pdf-preview" data={url} type="application/pdf" aria-label={"Aadhaar PDF · "+item.label}>
            <p>Use the open button to view this PDF.</p>
          </object> :
            <img className="admin-detail-aadhaar-image" src={url} alt={"Aadhaar "+item.label}/>}
          <button type="button" className="admin-document-open-button" disabled={Boolean(busy)} onClick={()=>openFile(item)}>{item.openLabel}</button>
        </> : <div className="admin-document-empty">No file uploaded for this side.</div>}
      </div>;
    })}
    <section className="profile-account admin-aadhaar-management">
      {Boolean(doc.url || doc.backUrl) && <div className="verification-row">
        <strong className="verification-status" data-verified={Boolean(doc.verified)}>{doc.verified ? "Verified" : "Pending verification"}</strong>{" "}
        {doc.url && <button type="button" disabled={Boolean(busy)} onClick={changeVerification}>
          {doc.verified ? "Remove verification" : "Verify Aadhaar"}
        </button>}
      </div>}
      <div className="document-editor"><h3>Manage Aadhaar documents</h3>
        <form onSubmit={save}><fieldset disabled={Boolean(busy)}>
          <label>Document side<select name="side" defaultValue="back"><option value="back">Back</option><option value="front">Front / original document</option></select></label>
          <label>New document (up to 5 MB)<input required type="file" name="aadhaarDocument" accept="image/jpeg,image/png,image/webp,application/pdf"/></label>
          <button type="submit">{busy==="upload" ? "Saving…" : "Save selected side"}</button>
        </fieldset></form>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {fallback && <a href={fallback.url} target="_blank" rel="noreferrer">Open {fallback.label.toLowerCase()} in a new tab</a>}
    </section>
  </>;
}

import {useEffect,useState} from "react";
import api from "../../services/api";
import "./directUpi.css";

const money = paise => (paise/100).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2});
const errorText = err => err.response?.data?.message || err.message || "Please try again.";

function PaymentCode({claim}) {
  const [image,setImage] = useState("");
  const [error,setError] = useState(false);
  useEffect(()=>{
    let active = true, url;
    const controller = new AbortController();
    api.get("/member-services/upi/"+claim._id+"/qr-image",{responseType:"blob",signal:controller.signal})
      .then(({data})=>{if (active) {url=URL.createObjectURL(data);setImage(url);}})
      .catch(()=>{if (active) setError(true);});
    return ()=>{active=false;controller.abort();if(url) URL.revokeObjectURL(url);};
  },[claim._id]);
  return <div className="upi-transfer">
    {image && <img className="upi-code" width="260" src={image} alt={"UPI payment QR for "+claim.payeeName}/>}
    <div><strong>{money(claim.amountPaise)}</strong><p>{claim.payeeName}<br/>{claim.vpa}</p>
      <p>Scan this library QR or open your UPI app. Enter the amount shown above.</p>
      {error && <p role="alert">The QR could not be displayed. Use the UPI link or the UPI ID above.</p>}
      <a href={claim.link} className="upi-open">Open UPI app</a>
    </div>
  </div>;
}

export function StudentUpi({data,cycle,act,busy}) {
  if (!data) return null;
  const {active,history,enabled} = data;
  const max = (cycle?.maxPayment || 0)/100;
  return <section className="upi-panel">
    {(active || enabled && max > 0) && <h3>Pay the library by UPI</h3>}
    {!active && enabled && max>0 && <form key={cycle.from+"/"+max} onSubmit={e=>{
      e.preventDefault();
      act("post","/upi/start",{amount:new FormData(e.currentTarget).get("amount"),from:cycle.from,expectedBalance:cycle.maxPayment});
    }}>
      <label>Amount to pay (₹)<input name="amount" required type="number" min="0.01" max={max} step=".01" defaultValue={max}/></label>
      <button disabled={busy}>Pay Online</button>
    </form>}
    {active?.status==="Draft" && <>
      <PaymentCode key={active._id} claim={active}/>
      <form onSubmit={e=>{
        e.preventDefault();
        act("post","/upi/"+active._id+"/report",{reference:new FormData(e.currentTarget).get("reference")});
      }}>
        <label>UPI transaction ID (12-digit UTR)<input name="reference" required type="text" pattern="[0-9]{12}" inputMode="numeric" maxLength={12} autoComplete="off"/></label>
        <small>After paying, copy the bank reference from your UPI app. Reception will check the credit and issue your receipt.</small>
        <div className="ms-actions"><button disabled={busy}>Submit payment reference</button>
          <button type="button" className="upi-secondary" disabled={busy} onClick={()=>{
            if(window.confirm("Cancel this QR? If you have already paid, submit the UTR instead.")) act("delete","/upi/"+active._id);
          }}>Cancel unpaid QR</button></div>
      </form>
    </>}
    {active?.status==="Pending" && <p role="status"><strong>Verification pending · {money(active.amountPaise)}</strong><br/>UTR {active.reference}. Reception has received your payment report.</p>}
    {history.length>0 && <details><summary>Recent UPI reports</summary>
      <ul>{history.map(row=><li key={row._id}><div><strong>{money(row.amountPaise)} · {row.receipt?.voidedAt ? "Receipt cancelled" : row.status}</strong>
        <small>UTR {row.reference}{row.reason && " · "+row.reason}</small></div></li>)}</ul>
    </details>}
  </section>;
}

async function imageForUpload(file) {
  if (!file || !["image/png","image/jpeg","image/webp"].includes(file.type) || file.size>5*1024*1024)
    throw Error("Choose a JPG, PNG or WebP QR image up to 5 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height = Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/png");
  } finally {URL.revokeObjectURL(url);}
}

function RecipientForm({current,request,reload}) {
  const [draft,setDraft] = useState(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  async function choose(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);setMessage("");setDraft(null);
    try {
      const image = await imageForUpload(file);
      const {data} = await request("post","/upi/preview",{image});
      setDraft({...data,image});
    } catch(err) {setMessage(errorText(err));}
    finally {setBusy(false);}
  }
  async function save(e) {
    e.preventDefault();
    if (!draft || !window.confirm("Students will send fees to "+draft.vpa+" ("+draft.name+"). Have you checked this recipient in your banking app?")) return;
    setBusy(true);setMessage("");
    try {
      await request("put","/upi/settings",{image:draft.image,expectedVpa:draft.vpa});
      setMessage("Library QR saved.");setDraft(null);await reload();
    } catch(err){setMessage(errorText(err));}
    finally {setBusy(false);}
  }
  return <details open={current ? undefined : true}><summary>Library payment QR settings</summary>
    {current && <p>Current recipient: <strong>{current.name}</strong> · {current.vpa}</p>}
    <form onSubmit={save}><fieldset disabled={busy}>
      <label>Upload library UPI QR<input type="file" accept="image/png,image/jpeg,image/webp" onChange={choose}/></label>
      <small>Choose the reusable QR you display at reception.</small>
      {draft && <><img className="upi-code" src={draft.image} alt="Library QR preview"/>
        <strong>{draft.name} · {draft.vpa}</strong>
        <button disabled={busy}>Save library QR</button></>}
    </fieldset></form>
    {message && <p role="status">{message}</p>}
  </details>;
}

export function AdminUpi({data,act,busy,request,reload}) {
  if (!data) return null;
  return <section className="upi-panel"><h3>Verify UPI payments</h3>
    <RecipientForm current={data.settings} request={request} reload={reload}/>
    {data.pending.length===0 ? <p>No payments awaiting verification.</p> : <>
      <p>Match the UTR and amount with a credit in the library bank account before confirming.</p>
      <ul className="upi-review">{data.pending.map(row=><li key={row._id}>
        <div><strong>{row.name} · {money(row.amountPaise)}</strong><small>{row.libraryId} · UTR {row.reference}</small>
          <small>Paid to {row.payee.vpa} · Reported {new Date(row.submittedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small></div>
        <div className="ms-actions"><button disabled={busy} onClick={()=>{
          if(window.confirm("Confirm that the library received "+money(row.amountPaise)+" with UTR "+row.reference+"?"))
            act("patch","/upi/"+row._id+"/review",{decision:"Confirmed"});
        }}>Confirm payment</button>
        <button className="upi-secondary" disabled={busy} onClick={()=>{
          const reason = window.prompt("Reason to show the student (up to 180 characters)");
          if(reason?.trim()) act("patch","/upi/"+row._id+"/review",{decision:"Rejected",reason:reason.trim()});
        }}>Reject</button></div>
      </li>)}</ul>
    </>}
  </section>;
}

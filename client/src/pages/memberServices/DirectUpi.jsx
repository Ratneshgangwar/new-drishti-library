import {useEffect,useState} from "react";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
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

function SavedQr({version}) {
  const [url,setUrl] = useState("");
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    let objectUrl;
    adminApi.get("/member-services/upi/settings/qr-image",{
      headers:{Authorization:"Bearer "+localStorage.getItem("library_admin_token")},
      responseType:"blob",signal:controller.signal
    }).then(({data})=>{
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(data);
      setUrl(objectUrl);
    }).catch(()=>{ if (!controller.signal.aborted) setError(true); });
    return ()=>{controller.abort(); if(objectUrl) URL.revokeObjectURL(objectUrl);};
  },[version,attempt]);
  if (url) return <img className="qr-thumbnail" src={url} alt="Saved library payment QR"/>;
  if (error) return <button type="button" className="upi-secondary" onClick={()=>{setError(false);setAttempt(n=>n+1);}}>Retry QR preview</button>;
  return <p role="status">Loading QR…</p>;
}

export function LibraryQr({current,request,reload}) {
  const [draft,setDraft] = useState(null);
  const [confirmed,setConfirmed] = useState(false);
  const [busy,setBusy] = useState("");
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  async function choose(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    setBusy("read");setMessage("");setError("");setDraft(null);setConfirmed(false);
    try {
      const image = await imageForUpload(file);
      const {data} = await request("post","/upi/preview",{image});
      setDraft({...data,image});
    } catch(err) {setError(errorText(err));}
    finally {setBusy("");}
  }
  async function save(event) {
    event.preventDefault();
    if (!draft || !confirmed || busy) return;
    setBusy("save");setMessage("");setError("");
    try {
      await request("put","/upi/settings",{image:draft.image,expectedVpa:draft.vpa});
      setMessage("Library QR saved.");setDraft(null);
      await reload();
    } catch(err){setError(errorText(err));}
    finally {setBusy("");}
  }
  return <section className="fee-paper qr-settings">
    <div className="fee-section-head"><h3>Library payment QR</h3>
      <span className="fee-status" data-status={current ? "Paid" : "Needs setup"}>{current ? "Active" : "Not set up"}</span></div>
    {current && <div className="qr-recipient">
      <SavedQr key={current.imageId || current.vpa} version={current.imageId}/>
      <div><small>Current recipient</small><strong>{current.name}</strong><span>{current.vpa}</span></div>
    </div>}
    <form onSubmit={save}><fieldset disabled={Boolean(busy)}>
      <label className="qr-file-label"><span>{current ? "Replace payment QR" : "Upload payment QR"}</span>
        <small>Choose the reusable UPI QR from your library counter. JPG, PNG or WebP, up to 5 MB.</small>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={choose}/>
      </label>
      {busy==="read" && <p role="status">Reading QR…</p>}
      {draft && <div className="qr-draft">
        <div className="qr-recipient"><img className="qr-thumbnail" src={draft.image} alt="New QR preview"/>
          <div><small>Recipient on this QR</small><strong>{draft.name}</strong><span>{draft.vpa}</span></div></div>
        <label className="qr-confirm"><input type="checkbox" checked={confirmed} required onChange={e=>setConfirmed(e.target.checked)}/>
          <span>I checked this UPI ID against the library’s bank app.</span></label>
        <div className="ms-actions"><button type="submit" disabled={!confirmed || Boolean(busy)}>{busy==="save" ? "Saving…" : "Save library QR"}</button>
          <button type="button" className="upi-secondary" onClick={()=>{setDraft(null);setConfirmed(false);}}>Discard preview</button></div>
      </div>}
    </fieldset></form>
    {message && <p role="status" className="fee-notice">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function AdminUpi({data,act,busy}) {
  const [message,setMessage] = useState("");
  return <section className="fee-paper"><h3>Verify UPI payments</h3>
    {message && <p role="status" className="fee-notice">{message}</p>}
    {data.pending.length===0 ? <p>No payments awaiting verification.</p> : <>
      <p>Match the UTR and amount with a credit in the library bank account before confirming.</p>
      <ul className="upi-review">{data.pending.map(row=><li key={row._id}>
        <div><strong>{row.name} · {money(row.amountPaise)}</strong><small>{row.libraryId} · UTR {row.reference}</small>
          <small>Paid to {row.payee.vpa} · Reported {new Date(row.submittedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small></div>
        <div className="ms-actions"><button disabled={busy} onClick={()=>{
          if(window.confirm("Confirm that the library received "+money(row.amountPaise)+" with UTR "+row.reference+"?"))
            act("patch","/upi/"+row._id+"/review",{decision:"Confirmed"},()=>setMessage("Payment confirmed for "+row.name+" · "+money(row.amountPaise)));
        }}>Confirm payment</button>
        <button className="upi-secondary" disabled={busy} onClick={()=>{
          const reason = window.prompt("Reason to show the student (up to 180 characters)");
          if(reason?.trim()) act("patch","/upi/"+row._id+"/review",{decision:"Rejected",reason:reason.trim()},()=>setMessage("Payment report rejected for "+row.name));
        }}>Reject</button></div>
      </li>)}</ul>
    </>}
  </section>;
}

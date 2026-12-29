import {useEffect, useState} from "react";
import adminApi from "../../services/adminApi";

export default function ApproveFacePhoto({student, token}) {
  const [record,setRecord] = useState(null);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const path = "/attendance/face/approval/" + student._id;
  useEffect(() => {
    let active = true;
    adminApi.get(path,{headers:{Authorization:"Bearer "+token}}).then(({data}) => {
      if (active) setRecord(data);
    }).catch(() => {if (active) setMessage("Reopen the profile to check photo approval.");});
    return () => { active = false; };
  },[path,token]);
  async function approve() {
    if (!window.confirm("Have you checked that the displayed photo belongs to this student?")) return;
    setBusy(true);
    try {
      await adminApi.post(path,{reference:record.reference},{headers:{Authorization:"Bearer "+token}});
      setRecord({...record,approved:true});
      setMessage("");
    } catch (error) {setMessage(error.response?.data?.message || "Unable to approve photo.");}
    finally {setBusy(false);}
  }
  return <div className="admin-document-detail-card"><strong>Face attendance</strong>
    {record?.approved ? <p>Profile photo approved</p> :
    <button type="button" disabled={busy || !record?.reference} onClick={approve}>Approve profile photo</button>}
    <small role="status">{message}</small></div>;
}

import {useEffect,useRef,useState} from "react";
import {alertState,enablePhoneAlerts,stopPhoneAlerts,supported} from "./phone";
import "./alerts.css";

export default function PhoneAlerts({role="student"}) {
  const [state,setState]=useState("checking"), [message,setMessage]=useState("");
  const received=useRef(false);
  useEffect(()=>{
    let active=true;
    if(!supported()){setState("unsupported");return;}
    alertState(role).then(on=>{if(active)setState(on?"on":"off");})
      .catch(()=>{if(active){setState("unknown");setMessage("Could not check settings. Retry when connected.");}});
    function confirmed(event){
      if(event.data?.type==="portal-test-shown" && event.data.role===role){
        received.current=true;
        setMessage("Your browser displayed the test notification. Check your phone’s notification tray.");
      }
    }
    navigator.serviceWorker.addEventListener("message",confirmed);
    return ()=>{active=false;navigator.serviceWorker.removeEventListener("message",confirmed);};
  },[role]);
  async function toggle(){
    const previous=state;
    setState("busy");setMessage("");received.current=false;
    try{
      if(previous==="unknown"){setState(await alertState(role)?"on":"off");return;}
      if(previous==="on"){await stopPhoneAlerts(role);setState("off");return;}
      await enablePhoneAlerts(role);
      setState("on");
      if(!received.current)setMessage("Test sent. Check this device’s notification tray.");
    }catch(e){
      setMessage(e.response?.status===404?"Update the live backend, then retry.":e.response?.data?.message || e.message);
      try{setState(await alertState(role)?"on":"off");}catch{setState("unknown");}
    }
  }
  return <section className="nd-device-alerts" aria-label="Phone notifications">
    <div><h3>Phone notifications</h3><p>{role==="admin"?"Requests and reports on this device.":"Seat decisions, service updates and fee reminders on this device."}</p></div>
    <button type="button" aria-label="Phone notifications" role="switch" aria-checked={state==="on"}
      disabled={["busy","checking","unsupported"].includes(state)} onClick={toggle}>
      {{on:"On",off:"Off",busy:"Saving…",checking:"Checking…",unknown:"Retry",unsupported:"Unavailable"}[state]}
    </button>
    {(message || state==="unsupported") && <small role="status">{message || "Use a supported browser on HTTPS. On iPhone, open the portal from the Home Screen."}</small>}
  </section>;
}

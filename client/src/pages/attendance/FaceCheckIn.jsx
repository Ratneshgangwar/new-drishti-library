import {useEffect, useRef, useState} from "react";
import api from "../../services/api";
import "./face.css";

function locate() {
  return new Promise((resolve,reject) => {
    if (!navigator.geolocation) return reject(new Error("Location is unavailable on this phone."));
    navigator.geolocation.getCurrentPosition(({coords,timestamp}) => resolve({
      latitude:coords.latitude, longitude:coords.longitude, accuracy:coords.accuracy, timestamp
    }), () => reject(new Error("Allow precise location and try again.")),
    {enableHighAccuracy:true,maximumAge:0,timeout:15000});
  });
}
function capture(video) {
  if (!video?.videoWidth) throw new Error("Wait for the camera preview and retry.");
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(640,video.videoWidth);
  canvas.height = Math.round(canvas.width*video.videoHeight/video.videoWidth);
  canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
  return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Camera capture failed.")), "image/jpeg", .82));
}

export default function FaceCheckIn({onSaved}) {
  const video = useRef(null), stream = useRef(null), generation = useRef(0), first = useRef(null);
  const [consent,setConsent] = useState(false), [step,setStep] = useState("idle");
  const [message,setMessage] = useState(""), [busy,setBusy] = useState(false);
  const [attempt,setAttempt] = useState(null);
  function release() {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    first.current = null;
  }
  useEffect(() => () => {generation.current++; release();}, []);
  function stop() {
    generation.current++;
    release();
    setBusy(false);
    setStep("idle");
  }
  async function act() {
    const id = generation.current;
    setMessage(""); setBusy(true);
    try {
      if (step === "idle") {
        const location = await locate();
        if (id !== generation.current) return;
        const {data} = await api.post("/attendance/face/start",{consent,location});
        if (id !== generation.current) return;
        const media = await navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:640}},audio:false});
        if (id !== generation.current) {media.getTracks().forEach(track => track.stop());return;}
        stream.current = media;
        video.current.srcObject = media;
        await video.current.play();
        if (id !== generation.current) return;
        setAttempt(data); setStep("first");
      } else if (step === "first") {
        first.current = await capture(video.current);
        setStep("last");
      } else {
        const body = new FormData();
        body.append("first",first.current,"first.jpg");
        body.append("last",await capture(video.current),"last.jpg");
        release();
        const fix = await locate();
        if (id !== generation.current) return;
        body.append("location",JSON.stringify(fix)); body.append("nonce",attempt.nonce);
        const {data} = await api.post("/attendance/face/finish",body,{timeout:80000,headers:{"Content-Type":"multipart/form-data"}});
        if (id !== generation.current) return;
        onSaved(data); setStep("idle"); setConsent(false);
        setMessage((data.already ? "Already present" : "Attendance marked") + " · " + data.day);
      }
    } catch (error) {
      if (id !== generation.current) return;
      release(); setStep("idle");
      setMessage(error.response?.data?.message || (error.name === "NotAllowedError" ? "Allow camera access and try again." : error.message));
    } finally {if (id === generation.current) setBusy(false);}
  }
  const side = attempt?.direction === "right" ? "left" : "right";
  return <section className="face-check">
    <h2>Face check-in</h2>
    <p>Mark attendance from your seat inside the library.</p>
    {step === "idle" && <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)} />
      I agree to compare my live camera images with my approved profile photo and save my check-in location for attendance.</label>}
    <video ref={video} muted playsInline hidden={step === "idle"} aria-label="Mirrored camera preview" />
    {step !== "idle" && <strong>{step === "first" ? "Centre your face and take the first photo." : "Move your face towards the " + side + " edge of the preview and take the second photo."}</strong>}
    <div><button type="button" onClick={act} disabled={!consent || busy}>{busy ? "Please wait…" : step === "idle" ? "Start face check-in" : step === "first" ? "Take first photo" : "Verify attendance"}</button>
    {step !== "idle" && !busy && <button type="button" onClick={stop}>Cancel</button>}</div>
    <output aria-live="polite">{message}</output>
  </section>;
}

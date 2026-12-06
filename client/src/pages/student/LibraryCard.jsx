import { useEffect, useState } from "react";
import { useAuth } from "../../context/useAuth";
import DashboardLink from "../../components/DashboardLink";
import { LanguageSwitch } from "../../language/LanguageBar";
import api from "../../services/api";
import { drawLibraryCard } from "./drawLibraryCard";
import "./library-card.css";

function loadImage(src) {
  const image=new Image();
  image.crossOrigin="anonymous";
  return new Promise((resolve,reject)=>{
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(Error("Profile photo unavailable."));
    image.src=src;
  });
}
async function portraitFor(student, signal) {
  const raw=typeof student.photo==="string"?student.photo:student.photo?.url || student.photo?.secure_url;
  if(!raw)return null;
  try {
    const base=new URL(api.defaults.baseURL,window.location.origin);
    const src=new URL(raw,base.origin+"/");
    if(!["https:","http:"].includes(src.protocol))throw Error("Invalid photo.");
    return await loadImage(src.href);
  } catch {
    const {data}=await api.get("/students/profile/card-photo",{responseType:"blob",signal});
    const url=URL.createObjectURL(data);
    try{return await loadImage(url);}finally{URL.revokeObjectURL(url);}
  }
}
export default function LibraryCard() {
  const { student,session:{retry} }=useAuth();
  const [result,setResult]=useState(null);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{retry();},[retry]);
  useEffect(()=>{
    if(!student)return;
    const controller=new AbortController();
    let url;
    async function prepare(){
      try {
        const [logo,portrait]=await Promise.all([loadImage("/LibraryLogo.png").catch(()=>null),portraitFor(student,controller.signal)]);
        if(controller.signal.aborted)return;
        const blob=await drawLibraryCard(student,logo,portrait);
        if(controller.signal.aborted)return;
        url=URL.createObjectURL(blob);setResult({student,attempt,url});
      } catch {if(!controller.signal.aborted)setResult({student,attempt,error:true});}
    }
    prepare();return ()=>{controller.abort();if(url)URL.revokeObjectURL(url);};
  },[student,attempt]);
  if(!student)return null;
  const card=result?.student===student && result.attempt===attempt ? result : null;
  return <main className="dr-card-page"><nav><DashboardLink/><LanguageSwitch/></nav><h1>My library card</h1>
    {card?.url ? <>
      <img className="dr-card-preview" src={card.url} alt={`New Drishti Library. ${student.fullName}. Library ID ${student.studentId}. Seat ${student.seat?.seatNumber||"not assigned"}. Study timing ${student.preferredShift||"not set"}. Father's name: ${student.fatherName||"not provided"}. Address: ${student.address||"not provided"}.`}/>
      <a className="dr-card-export" href={card.url} download={`New-Drishti-${student.studentId||"Library-Card"}.png`}>Download library card</a>
    </>:card?.error?<p role="alert">Could not prepare your card. <button onClick={()=>{retry();setAttempt(n=>n+1);}}>Retry</button></p>:<p role="status">Preparing your card…</p>}
  </main>;
}

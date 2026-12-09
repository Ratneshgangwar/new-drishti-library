import adminApi from "../services/adminApi";
const scope = role => role==="admin"?"/admin-alerts/":"/phone-alerts/";
const config = role => ({headers:{Authorization:"Bearer "+localStorage.getItem(role==="admin"?"library_admin_token":"library_token")}});
export const supported = () => window.isSecureContext && "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;
async function subscription(prefix) {
  const reg = await navigator.serviceWorker.getRegistration(prefix);
  if(reg?.scope !== new URL(prefix,location.origin).href) return null;
  return reg.pushManager.getSubscription();
}
export async function alertState(role) {
  if(!supported() || Notification.permission !== "granted") return false;
  const sub = await subscription(scope(role));
  if(!sub) return false;
  const {data} = await adminApi.post("/portal-alerts/status",{endpoint:sub.endpoint},config(role));
  return data.enabled === true;
}
async function retireOldReminder(options) {
  const old = await subscription("/");
  if(old && localStorage.getItem("drishtiPushOwner")) {
    await adminApi.delete("/updates/push",{...options,data:{endpoint:old.endpoint}});
    await old.unsubscribe();
    localStorage.removeItem("drishtiPushOwner");
  }
}
export async function stopPhoneAlerts(role) {
  if(!supported()) return;
  const options=config(role);
  const sub=await subscription(scope(role));
  if(sub) {
    try { await adminApi.delete("/portal-alerts",{...options,data:{endpoint:sub.endpoint},timeout:3000}); }
    finally { await sub.unsubscribe(); }
  }
  if(role==="student") await retireOldReminder(options);
}
export async function enablePhoneAlerts(role) {
const drishtiAccountOptions = config(role);

  if(Notification.permission !== "granted" && await Notification.requestPermission()!=="granted") throw Error("Allow notifications in your phone settings.");
  const prefix=scope(role);
  const reg=await navigator.serviceWorker.register(prefix+"sw.js",{scope:prefix,updateViaCache:"none"});
  const worker=reg.installing || reg.waiting || reg.active;
  if(!worker) throw Error("Phone alerts could not start. Try again.");
  if(worker.state!=="activated") await new Promise((resolve,reject)=>{
    function check() {
      if(!["activated","redundant"].includes(worker.state)) return;
      worker.removeEventListener("statechange",check);
      if(worker.state==="activated") resolve(); else reject(Error("Phone alert setup failed."));
    }
    worker.addEventListener("statechange",check);check();
  });
  let sub=await reg.pushManager.getSubscription();
  const {data}=await adminApi.get("/portal-alerts/key",config(role));
    const raw=atob(data.publicKey.replace(/-/g,"+").replace(/_/g,"/"));
const oldKey = sub?.options?.applicationServerKey;
if (oldKey && (oldKey.byteLength !== raw.length || new Uint8Array(oldKey).some((v,i)=>v !== raw.charCodeAt(i)))) { await sub.unsubscribe(); sub = null; }
if(!sub){
    
    sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
  }
  if (drishtiAccountOptions.headers.Authorization !== config(role).headers.Authorization) throw Error("Account changed. Reopen the portal.");
await adminApi.post("/portal-alerts/enable",sub.toJSON(),drishtiAccountOptions);
  if(role==="student") await retireOldReminder(config(role));
}

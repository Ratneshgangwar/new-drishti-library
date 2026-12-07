import { useState } from "react";
import adminApi from "../../services/adminApi";

const scope = "/admin-alerts/";
const supported = () => window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
function options() {
  return { headers:{ Authorization:"Bearer " + localStorage.getItem("library_admin_token") } };
}
export async function stopSeatAlerts() {
  if (!supported()) return;
  const config = options();
  const reg = await navigator.serviceWorker.getRegistration(scope);
  if (reg?.scope !== new URL(scope, location.origin).href) return;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  try { await sub.unsubscribe(); } finally {
    await adminApi.delete("/updates/admin-alerts", { ...config, data:{ endpoint:sub.endpoint }, timeout:2500 });
  }
}
async function enable() {
  if (await Notification.requestPermission() !== "granted") throw Error("Allow notifications in your device settings.");
  const reg = await navigator.serviceWorker.register(scope + "sw.js", { scope });
  const worker = reg.installing || reg.waiting || reg.active;
  if (!worker) throw Error("Push service unavailable. Try again.");
  if (worker.state !== "activated") await new Promise((resolve,reject) => {
    function check() {
      if (!["activated","redundant"].includes(worker.state)) return;
      worker.removeEventListener("statechange",check);
      if (worker.state === "activated") resolve(); else reject(Error("Push setup failed."));
    }
    worker.addEventListener("statechange",check); check();
  });
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const {data} = await adminApi.get("/updates/admin-alerts/key",options());
    const raw = atob(data.publicKey.replace(/-/g,"+").replace(/_/g,"/"));
    sub = await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
  }
  await adminApi.post("/updates/admin-alerts/enable",sub.toJSON(),options());
}
export default function SeatAlerts() {
  const [busy,setBusy] = useState(false), [message,setMessage] = useState("");
  async function run(on) {
    setBusy(true);
    try {
      if (on) await enable(); else await stopSeatAlerts();
      setMessage(on ? "Test sent. Check your phone notifications." : "Seat alerts turned off on this device.");
    } catch (err) { setMessage(err.response?.data?.message || err.message); }
    finally { setBusy(false); }
  }
  return <section aria-label="Seat issue notifications">
    <button type="button" className="admin-refresh-button" disabled={busy || !supported()} onClick={()=>run(true)}>Enable &amp; test phone alerts</button>{" "}
    <button type="button" disabled={busy || !supported()} onClick={()=>run(false)}>Turn off alerts</button>
    <p role="status">{supported() ? message : "Use a supported browser. On iPhone, open the portal from the Home Screen."}</p>
  </section>;
}

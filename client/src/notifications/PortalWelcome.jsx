import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { alertState, enablePhoneAlerts, supported } from "./phone";
import "./alerts.css";
import "./welcome.css";

let installEvent;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installEvent = event;
});
const installed = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const permission = () => window.Notification?.permission || "unsupported";
const pending = new Map();

function connect(role, id) {
  const key = role + ":" + id;
  if (!pending.has(key)) {
    pending.set(key, (async () => {
      if (!await alertState(role)) await enablePhoneAlerts(role);
    })().finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

export default function PortalWelcome() {
  const { student, adminSession } = useAuth();
  const { pathname } = useLocation();
  const admin = adminSession.profile;
  const account = pathname.startsWith("/admin") ? admin : student || admin;
  const role = account?.role;
  const id = account?._id || account?.studentId;
  const [perm, setPerm] = useState(permission);
  const [app, setApp] = useState(installed);
  const [hidden, hide] = useState(false);
  const [help, setHelp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);

  useEffect(() => {
    // Reuse the existing root reminder worker, including existing subscriptions.
    if (window.isSecureContext && "serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration("/").then(reg =>
        reg || navigator.serviceWorker.register("/reminder-sw.js", {scope: "/"})
      ).catch(() => {});
    }
    const sync = () => { setPerm(permission()); setApp(Boolean(installed())); };
    const finish = () => { setApp(true); setHelp(""); installEvent = null; };
    window.addEventListener("focus", sync);
    window.addEventListener("appinstalled", finish);
    return () => { window.removeEventListener("focus",sync); window.removeEventListener("appinstalled",finish); };
  }, []);

  useEffect(() => {
    let current = true;
    setError("");
    if (perm === "granted" && role && id && supported()) {
      connect(role,id).catch(e => {
        if (current) setError(e.response?.data?.message || e.message || "Phone alert setup failed.");
      });
    }
    return () => { current = false; };
  }, [role,id,perm,attempt]);

  async function allow() {
    setBusy(true);
    try { setPerm(await Notification.requestPermission()); }
    catch { setHelp("Open site settings in your browser to allow notifications."); }
    finally { setBusy(false); }
  }
  async function install() {
    const event = installEvent;
    if (!event) {
      setHelp(ios ? "In Safari, open Share, choose Add to Home Screen, then tap Add." :
        "Open your browser menu and choose Install app or Add to Home screen if available.");
      return;
    }
    installEvent = null;
    try { await event.prompt(); await event.userChoice; }
    catch { setHelp("Open your browser menu to install the app."); }
  }
  const ask = perm === "default" && supported();
  if (app && !ask && !error && perm !== "denied") return null;
  if (hidden) return null;
  return <aside className="nd-welcome" aria-label="App and phone notifications">
    <strong>New Drishti Library</strong>
    <p>{error ? "Phone alerts could not connect. " + error :
      ask ? "Allow phone alerts for seat requests, approvals and library updates." :
      perm === "denied" ? "Phone alerts are blocked. Allow notifications in your browser’s site settings." :
      !app && ios ? "Add the portal to your Home Screen. Open it there to set up phone alerts." :
      !app ? "Install the library portal on this device." : "Manage phone alerts in device settings."}</p>
    {help && <p role="status">{help}</p>}
    <div>{error && <button onClick={() => retry(n=>n+1)}>Retry phone alerts</button>}
      {ask && <button disabled={busy} onClick={allow}>Allow notifications</button>}
      {!app && <button onClick={install}>Install app</button>}
      <button onClick={() => {setError(""); setHelp(""); hide(true);}}>Later</button>
    </div>
  </aside>;
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import "./password-recovery.css";

export default function PasswordRecovery({ reset = false }) {
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get("token") || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (reset && location.hash) history.replaceState(history.state, "", location.pathname + location.search);
  }, [reset]);
  const badLink = reset && !/^[a-f0-9]{64}$/.test(token);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const fields = new FormData(e.currentTarget);
    setError("");
    if (reset && fields.get("password") !== fields.get("confirm")) {
      setError("The two passwords must match."); return;
    }
    setBusy(true);
    try {
      const {data} = reset
        ? await api.post("/students/reset-password", {token,password:fields.get("password")})
        : await api.post("/students/forgot-password", {email:fields.get("email")});
      setMessage(data.message);
    } catch (err) { setError(err.response?.data?.message || "Could not reach the library. Please try again."); }
    finally { setBusy(false); }
  }
    const title = badLink ? "Open a fresh link" : message
    ? (reset ? "Password updated" : "Check your email")
    : (reset ? "Choose a new password" : "Forgot your password?");
  return (
    <main className="nd-recovery">
      <section className="recovery-card" aria-labelledby="recovery-title">
        <header className="recovery-brand">
          <img src="/LibraryLogo.png" width="46" height="46" alt="" />
          <strong>New Drishti Library</strong>
        </header>
        <div className="recovery-body">
          <span className="recovery-symbol" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              {message && reset ? <path d="m4 12 5 5L20 6" /> :
                message ? <><rect x="2.5" y="5" width="19" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></> :
                <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2" /></>}
            </svg>
          </span>
          <h1 id="recovery-title">{title}</h1>
          {badLink ? <p>Open the complete link in your email, or request a new one below.</p> :
            message ? <p role="status">{reset ? "You can now sign in with your new password." : "If your email is registered, a reset link will arrive shortly. Check your inbox and spam folder."}</p> :
            <form onSubmit={submit}>
              {reset ? <>
                <label>New password<input name="password" type="password" minLength={6} autoComplete="new-password" required /></label>
                <label>Confirm new password<input name="confirm" type="password" minLength={6} autoComplete="new-password" required /></label>
              </> : <label>Registered student email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
              {error && <p role="alert">{error}</p>}
              <button className="recovery-primary" disabled={busy}>{busy ? "Please wait…" : reset ? "Save new password" : "Send reset link"}</button>
            </form>}
          {reset && !message && <Link className="recovery-link" to="/forgot-password">Request a fresh link</Link>}
          {!reset && message && <button className="recovery-secondary" type="button" onClick={()=>setMessage("")}>Try another email or request again</button>}
        </div>
        <footer className="recovery-footer"><Link to="/login"><span aria-hidden="true">←</span> Back to student login</Link></footer>
      </section>
    </main>
  );
}

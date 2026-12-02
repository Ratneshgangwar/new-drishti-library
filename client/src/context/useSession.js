import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import api from "../services/api";
import adminApi from "../services/adminApi";

function subscribe(listener) {
  window.addEventListener("storage", listener);
  window.addEventListener("auth-changed", listener);
  window.addEventListener("pageshow", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("auth-changed", listener);
    window.removeEventListener("pageshow", listener);
  };
}

export function useSession(admin = false) {
  const tokenKey = admin ? "library_admin_token" : "library_token";
  const profileKey = admin ? "library_admin" : "library_student";
  const token = useSyncExternalStore(subscribe, () => localStorage.getItem(tokenKey));
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && localStorage.getItem(tokenKey) === token;
    function invalidate() {
      if (!current()) return;
      localStorage.removeItem(tokenKey);
      localStorage.removeItem(profileKey);
      window.dispatchEvent(new Event("auth-changed"));
    }
    let expiry;
    async function verify() {
      try {
        const client = admin ? adminApi : api;
        const { data } = await client.get(admin ? "/admin/profile" : "/students/profile", {
          headers: { Authorization: "Bearer " + token }, signal: controller.signal
        });
        if (!current()) return;
        const profile = admin ? data.admin : data.student;
        if (!data.success || profile?.role !== (admin ? "admin" : "student") ||
            ["blocked", "inactive"].includes(profile.accountStatus)) return invalidate();
        const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
        const remaining = payload.exp * 1000 - Date.now();
        if (!Number.isFinite(remaining) || remaining <= 0) return invalidate();
        expiry = setTimeout(invalidate, remaining);
        setResult({ token, profile });
      } catch (err) {
        if (!current()) return;
        if ([401,403,404].includes(err.response?.status)) invalidate();
        else setResult({ token, error: "Session check failed. Check your connection and retry." });
      }
    }
    verify();
    return () => { controller.abort(); clearTimeout(expiry); };
  }, [token, tokenKey, profileKey, admin, attempt]);
  const valid = token && result?.token === token;
  return { profile: valid ? result.profile : null, loading: Boolean(token && !valid),
    error: valid ? result.error : "", retry };
}

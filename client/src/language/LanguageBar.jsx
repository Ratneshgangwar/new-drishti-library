import { createContext, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { LanguageContext } from "drishti-language/localize";

const preference = "drishti.language";
function savedLanguage() {
  try { return localStorage.getItem(preference) === "hi" ? "hi" : "en"; }
  catch { return "en"; }
}
const publicPages = new Set(["/about", "/features", "/courses", "/pricing", "/shifts", "/gallery", "/faq", "/motivation", "/contact"]);

const LanguageAction = createContext(null);

export default function LanguageBar({ children }) {
  const [language, setLanguage] = useState(savedLanguage);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  useEffect(() => {
    function sync(event) { if (!event.key || event.key === preference) setLanguage(savedLanguage()); }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function change(next) {
    setLanguage(next);
    try { localStorage.setItem(preference, next); } catch { /* Current tab still works. */ }
  }
  return <LanguageContext.Provider value={language}>
    <LanguageAction.Provider value={change}>{children}</LanguageAction.Provider>
  </LanguageContext.Provider>;
}

export function LanguageSwitch() {
  const language = useContext(LanguageContext);
  const change = useContext(LanguageAction);
  const { pathname } = useLocation();
  const publicUrl = new URL(pathname, location.origin).href;
  return <div className="language-bar" aria-label="Language / भाषा" translate="no">
      <button type="button" lang="en" translate="no" aria-pressed={language === "en"} onClick={() => change("en")}>English</button>
      <button type="button" lang="hi" translate="no" aria-pressed={language === "hi"} onClick={() => change("hi")}>हिन्दी</button>
      {publicPages.has(pathname) && <a translate="no" target="_blank" rel="noopener noreferrer"
        href={"https://translate.google.com/translate?" + new URLSearchParams({ sl: "auto", tl: language === "hi" ? "en" : "hi", u: publicUrl })}>
        Google Translate ↗
      </a>}
    </div>;
}

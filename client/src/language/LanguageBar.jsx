import { createPortal } from "react-dom";
import { createContext, useContext, useEffect, useState } from "react";
import { LanguageContext } from "drishti-language/localize";

const preference = "drishti.language";
function savedLanguage() {
  try { return localStorage.getItem(preference) === "hi" ? "hi" : "en"; }
  catch { return "en"; }
}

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
  return createPortal(<div className="language-bar portal-language" role="group" aria-label="Language / भाषा" translate="no">
      <button type="button" lang="en" translate="no" aria-pressed={language === "en"} onClick={() => change("en")}>English</button>
      <button type="button" lang="hi" translate="no" aria-pressed={language === "hi"} onClick={() => change("hi")}>हिन्दी</button>
    </div>, document.body);
}

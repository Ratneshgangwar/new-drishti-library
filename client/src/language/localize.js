import { createContext, createElement, Fragment, useContext } from "react";
import hindi from "./hi.json";

export const LanguageContext = createContext("en");
const labels = new Map(Object.entries(hindi).map(([key, value]) => [key.toLowerCase(), value]));

export function translate(value) {
  if (typeof value !== "string") return value;
  const key = value.trim().replace(/\s+/g, " ").toLowerCase();
  const translated = labels.get(key);
  if (translated) return value.replace(/\S[\s\S]*\S|\S/, () => translated);
  if (key.endsWith(" *") && labels.has(key.slice(0, -2))) return labels.get(key.slice(0, -2)) + " *";
  const dynamic = [
    [/^A quiet desk,.+starting at (₹[\d,]+)\.$/, m => "एक शांत मेज़ और पढ़ने का अपना समय। न्यू दृष्टि लाइब्रेरी में मासिक शुल्क " + m[1] + " से शुरू होता है।"],
    [/^The Normal Seat is listed at (₹[\d,]+) per month and the Special Seat at (₹[\d,]+) per month\..+$/, m => "सामान्य सीट का मासिक शुल्क " + m[1] + " और विशेष सीट का " + m[2] + " है। वर्तमान शुल्क और उपलब्धता लाइब्रेरी से पूछें।"],
    [/^Paid till (.+)$/i, m => m[1] + " तक शुल्क जमा"],
    [/^Due since (.+)$/i, m => m[1] + " से बकाया"],
    [/^Only (\d+) seats? left$/i, m => "केवल " + m[1] + " सीटें शेष"],
    [/^(\d+) seats? available$/i, m => m[1] + " सीटें उपलब्ध"],
    [/^(\d+) days left$/i, m => m[1] + " दिन शेष"],
  ];
  for (const [pattern, format] of dynamic) {
    const match = value.match(pattern);
    if (match) return format(match);
  }
  return value;
}

const wrappers = new Map();
const attributes = ["title", "alt", "placeholder", "aria-label"];
function content(value) {
  return Array.isArray(value) ? value.map(content) : translate(value);
}

// Keep React in charge of its text nodes and preserve the original form values.
function localized(type) {
  if (!wrappers.has(type)) {
    function Localized(props) {
      const language = useContext(LanguageContext);
      if (language !== "hi" || props.translate === "no") return createElement(type, props);
      const result = { ...props };
      for (const attr of attributes) if (typeof props[attr] === "string") result[attr] = translate(props[attr]);
      if (type === "option" && props.value === undefined && typeof props.children === "string") result.value = props.children;
      if (type !== "textarea" && type !== "script" && type !== "style") result.children = content(props.children);
      return createElement(type, result);
    }
    wrappers.set(type, Localized);
  }
  return wrappers.get(type);
}

export function withLanguage(factory) {
  return (type, props, ...args) => {
    // Router links forward their children and accessible labels to an anchor.
    const rendersText = type === Fragment || typeof type === "string" || (props && Object.hasOwn(props, "to"));
    return factory(rendersText ? localized(type) : type, props, ...args);
  };
}

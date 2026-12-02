import { jsx as single, jsxs as multiple } from "react/jsx-runtime";
import { withLanguage } from "./localize";
export { Fragment } from "react/jsx-runtime";
export const jsx = withLanguage(single);
export const jsxs = withLanguage(multiple);

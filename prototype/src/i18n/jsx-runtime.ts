/* React's JSX runtime with translation. vite.config.ts points the compiler here. */
import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from "react/jsx-runtime";
import { localize } from "./localize";

export { Fragment };
export const jsx: typeof reactJsx = (type, props, key) => reactJsx(type, localize(type, props), key);
export const jsxs: typeof reactJsxs = (type, props, key) => reactJsxs(type, localize(type, props), key);

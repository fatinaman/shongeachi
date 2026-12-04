import { Fragment, jsxDEV as reactJsxDEV } from "react/jsx-dev-runtime";
import { localize } from "./localize";

export { Fragment };
export const jsxDEV: typeof reactJsxDEV = (type, props, ...rest) => reactJsxDEV(type, localize(type, props), ...rest);

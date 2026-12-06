/* The compiler asks the root of the import source for createElement when a key follows a spread. */
import { createElement as reactCreateElement, type Attributes, type ElementType, type ReactNode } from "react";
import { localize } from "./localize";

export const createElement = (type: ElementType, props: Attributes | null, ...children: ReactNode[]) =>
  reactCreateElement(type, localize(type, props ?? {}) as Attributes, ...children);

/*
  Translates the words of one element as it is created. Only HTML elements and the router's links
  are touched: whatever our components pass along is translated where it finally lands. translate="no"
  keeps an element's words as written.
*/
import { Fragment } from "react";
import { Link, NavLink } from "react-router";
import { getLang } from "./lang";
import { translate } from "./translate";

const ATTRIBUTES = ["placeholder", "aria-label", "alt", "title"];
type Props = Record<string, unknown>;

const isText = (v: unknown) => typeof v === "string" || typeof v === "number";
const isGap = (v: unknown) => v === null || v === undefined || typeof v === "boolean";

/** Joins neighbouring words and values into one sentence, translated whole, keeping each position. */
function children(list: unknown[]) {
  const out = list.slice();
  let start = -1;
  let line = "";
  const finish = () => {
    if (start >= 0) out[start] = translate(line);
    start = -1;
    line = "";
  };
  list.forEach((child, i) => {
    if (isText(child)) {
      if (start < 0) start = i;
      line += String(child);
      out[i] = null;
    } else if (!isGap(child)) finish();
  });
  finish();
  return out;
}

export function localize<P>(type: unknown, props: P): P {
  const shows = typeof type === "string" || type === Fragment || type === Link || type === NavLink;
  if (getLang() !== "bn" || !shows) return props;
  const given = props as Props;
  if (given.translate === "no") return props;
  const next: Props = { ...given };
  const inside = given.children;
  // A choice without its own value must keep sending the English one.
  if (type === "option" && given.value === undefined) next.value = Array.isArray(inside) ? inside.filter(isText).join("") : inside;
  if (Array.isArray(inside)) next.children = children(inside);
  else if (isText(inside)) next.children = translate(String(inside));
  for (const name of ATTRIBUTES) if (typeof next[name] === "string") next[name] = translate(next[name] as string);
  return next as P;
}

import type { DeckOp } from "@agentpages/protocol";
import { insert } from "../insert.js";
import { remove } from "../remove.js";
import { replace } from "../replace.js";
import { set } from "../set.js";
import type { Bench } from "../targets.js";
import { areCells, replaceCell } from "./cells.js";
import { insertWords, removeWords, replaceWords } from "./edits.js";
import { areWorded, styleWords } from "./style.js";
import { rewordWhole } from "./whole.js";

type OpOf<K extends DeckOp["op"]> = Extract<DeckOp, { op: K }>;

/** Inserts words beside others, or things of their own. */
export const insertAny = (bench: Bench, { at, ...op }: OpOf<"insert">): void => {
  if ("find" in at) insertWords(bench, { ...op, at });
  else insert(bench, { ...op, at });
};

/** Writes quoted words, a cell, a text, an element or a slide anew. */
export const replaceAny = (bench: Bench, { target, content, ...guard }: OpOf<"replace">): void => {
  if ("find" in target) replaceWords(bench, { target, content });
  else if ("element" in target && areCells(target)) replaceCell(bench, { target, content, ...guard });
  else if ("text" in content) rewordWhole(bench, { target, text: content.text, guard });
  else replace(bench, { target, html: content.html, guard });
};

/** Removes quoted words, or things whole. */
export const removeAny = (bench: Bench, { target, ...op }: OpOf<"delete">): void => {
  if ("find" in target) removeWords(bench, target);
  else remove(bench, { ...op, target });
};

/** A look has one background, so the colour of it is all of it. */
const renamed = ({ style, ...op }: OpOf<"set">): OpOf<"set"> =>
  style === undefined ? op : { ...op, style: Object.fromEntries(Object.entries(style).map(([name, value]) => [name === "background-color" ? "background" : name, value])) };

/** Sets what words and cells look like, or anything else. */
export const setAny = (bench: Bench, sent: OpOf<"set">): void => {
  const op = renamed(sent);
  const { target } = op;
  if (areWorded(target)) styleWords(bench, { ...op, target });
  else set(bench, op);
};

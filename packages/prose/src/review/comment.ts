import type { DocNames } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import type { LetterRange } from "../edit/change.js";
import { Refused } from "../model/refusal.js";
import type { Cover } from "../model/schema.js";
import { coversOf } from "../model/spans.js";
import { markOf } from "./marks.js";
import { setCovers } from "./settle.js";
import { lettersRead, wholeRead } from "./words.js";

const MAX_QUOTE = 1024;

/** What a thread is on: some letters of a block, or a block, a cell or whatever else has a marker, at its place. */
export type Commented = LetterRange | { pos: number };

/** A thread that begins, and what it is on. */
interface Beginning {
  thread: string;
  on: Commented;
  /** What the chips in its words may name. */
  names: DocNames;
}

const quoteOf = (doc: Node, { on, names }: Omit<Beginning, "thread">): string => ("from" in on ? lettersRead(doc, { ...on, names }) : wholeRead(doc.nodeAt(on.pos) ?? doc, names));

/** Puts a thread on something, beside the threads already on it. Returns what that says. */
export const commented = (doc: Node, { thread, on, names }: Beginning): { transform: Transform; quote: string } => {
  const [transform, quote, cover] = [new Transform(doc), quoteOf(doc, { on, names }), { kind: "comment", fields: { thread } } satisfies Cover];
  if ("pos" in on) setCovers(transform, [on.pos, [...coversOf(doc.nodeAt(on.pos) ?? doc), cover]]);
  else if (doc.textBetween(on.from, on.to).trim() === "") throw new Refused("wrong_target", { message: "A comment is on words: these letters are only space." });
  else transform.addMark(on.from, on.to, markOf(doc, "comment").create(cover.fields));
  return { transform, quote: Array.from(quote).slice(0, MAX_QUOTE).join("") };
};

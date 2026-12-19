import type { Node } from "prosemirror-model";
import { printMarkdown } from "../markdown/quick.js";
import { type Carried, lossesIn } from "./losses.js";
import { type Making, plainBlocks } from "./plain.js";

/** What CommonMark with tables, tasks and footnotes keeps: a toggle is HTML. */
const KEPT: ReadonlySet<Carried> = new Set(["toggle"]);

/** A document as plain Markdown, and what it could not carry. */
export const markdownFile = (doc: Node, { names }: Pick<Making, "names">): { blob: Uint8Array; losses: string[] } => ({
  blob: new TextEncoder().encode(printMarkdown(plainBlocks(doc, { names, kept: KEPT }))),
  losses: lossesIn(doc, KEPT),
});

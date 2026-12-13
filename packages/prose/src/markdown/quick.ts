import type { Mark, Node } from "prosemirror-model";
import { isKind } from "../model/places.js";
import { schema } from "../model/schema.js";
import { printed } from "./print.js";

/** Words in which Markdown reads nothing but words. */
const PLAIN = /^[\p{L}\p{N}](?:[\p{L}\p{N} ,.;:'"?()]*[\p{L}\p{N}.?)'"])?$/u;

/** Words that stay what they are beside any other. */
const WORDS = /^[\p{L}\p{N} ,.;:'"?()]*$/u;

const ADDRESS = /^https?:\/\/[\w./-]+$/u;

const SIGNS: Record<string, string> = { bold: "**", italic: "*", strike: "~~", code: "`" };

const LEADS: Record<string, string> = { paragraph: "", bullet: "- ", quote: "> " };

/** Some words with one mark, or none, written as Markdown writes them. */
const spanOf = (text: string, marks: readonly Mark[]): string | undefined => {
  const [mark, ...more] = marks;
  if (mark === undefined) return WORDS.test(text) ? text : undefined;
  if (more.length > 0 || !PLAIN.test(text)) return undefined;
  if (mark.type === schema.marks.link) return ADDRESS.test(String(mark.attrs.href)) ? `[${text}](${String(mark.attrs.href)})` : undefined;
  const sign = SIGNS[mark.type.name];
  return sign === undefined ? undefined : sign + text + sign;
};

const isBare = ({ marks }: Node): boolean => marks.length === 0;

/** Whether no two marked spans touch, where Markdown would join or part them. */
const isApart = (spans: readonly Node[]): boolean => !spans.map((span) => (isBare(span) ? "-" : "*")).join("").includes("**");

const wordsOf = (block: Node): string | undefined => {
  const spans = block.children;
  const words = spans.map(({ text, marks }) => (text === undefined ? undefined : spanOf(text, marks)));
  const all = words.join("");
  const fits = isApart(spans) && words.every((each) => each !== undefined) && /^[\p{L}].*[^ ]$/u.test(all) && !/www\./iu.test(all);
  return fits ? all : undefined;
};

const leadOf = (block: Node): string | undefined => {
  if (isKind(block, "heading")) return `${"#".repeat(Number(block.attrs.level))} `;
  if (isKind(block, "check")) return block.attrs.checked === true ? "- [x] " : "- [ ] ";
  if (isKind(block, "ordered")) return `${String(block.attrs.start ?? 1)}. `;
  return LEADS[String(block.attrs.kind)];
};

/**
 * One block of plain words as Markdown, without building the tree of it: the printer of Markdown takes a fifth of a
 * millisecond a block, which a document of thousands of blocks reads as seconds. Undefined where it takes more than words.
 */
const quickly = (block: Node): string | undefined => {
  const lead = block.type === schema.nodes.textblock ? leadOf(block) : undefined;
  const words = lead === undefined ? undefined : wordsOf(block);
  return lead === undefined || words === undefined ? undefined : lead + words;
};

/** Blocks as Markdown: one that Markdown reads as plain words at once, and any others through the printer. */
export const printMarkdown = (blocks: readonly Node[]): string => {
  const [only, ...more] = blocks;
  const quick = only === undefined || more.length > 0 ? undefined : quickly(only);
  return quick ?? printed(blocks);
};

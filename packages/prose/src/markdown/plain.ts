import type { Mark, Node } from "prosemirror-model";
import { isAtom } from "../model/places.js";
import { atomText } from "./spans.js";
import { around } from "./tags.js";

/** What Markdown may read as more than words, where it is. All other text is words, whatever is beside it. */
const SIGNS: RegExp = new RegExp(
  [
    String.raw`[\\\u0060\p{Cc}]|[^\S ]`,
    String.raw`\*(?! )|(?<! )\*`,
    String.raw`_(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}_])_`,
    String.raw`^~|~(?![\p{L}\p{N} ])`,
    String.raw`\[(?=\^)|\](?=[(\[:{]|$)|:\w+\[|!$`,
    String.raw`<(?![ \d=])|&(?=#|\w*;|\w*$)`,
    String.raw`:/|www\.|^@|[\w.+-]@`,
  ].join("|"),
  "iu",
);

/** What is more than words at the start of a line, or at its end. */
const LINE_SIGNS = /^(?:\s|#+(?:\s|$)|>|[+-](?:[\s-]|$)|::|\d+[.)](?:\s|$)|\[[ x]\]\s)|\s#*$/iu;

const ADDRESS = /^https?:\/\/[^\s\p{Cc}()<>\\;]+$/u;

/** An address that is a link as it stands between spaces. */
const BARE_ADDRESS = /^https?:\/\/[a-z\d-]+(?:\.[a-z\d-]+)+(?:\/[\w./-]*[a-z\d/])?$/iu;

/** Words with a mark, the letter before them and the text after them. */
interface Span {
  text: string;
  before: string;
  after: string;
}

const isSpace = (letter: string): boolean => letter === "" || letter === " ";

/** Whether an address ends before this text, as a sentence may end right after it. */
const isAfterAddress = (text: string): boolean => /^[.,;:!?]?(?:\s|$)/u.test(text);

/** Whether a sign of a style between these two letters starts or ends it. */
const isEdge = (inner: string, outer: string): boolean => /[\p{L}\p{N}]/u.test(inner) || /^[ \p{P}$+<=>^|~]?$/u.test(outer);

/** Whether the brackets before some words would take them in. */
const isTaken = ({ text, before }: Span): boolean => before === "]" && /^[([{:]/u.test(text);

const signedWith =
  (sign: string) =>
  ({ text, before, after }: Span): string | undefined =>
    isEdge(text.slice(0, 1), before) && isEdge(text.slice(-1), after.slice(0, 1)) ? sign + text + sign : undefined;

const taggedWith =
  (mark: Mark) =>
  ({ text }: Span): string => {
    const [start, end] = around(mark);
    return start + text + end;
  };

const linkedTo =
  (address: string) =>
  ({ text }: Span): string | undefined =>
    ADDRESS.test(address) && !/[[\]]/u.test(text) ? `[${text}](${address})` : undefined;

const coded = ({ text }: Span): string | undefined => (/[`\p{Cc}]/u.test(text) ? undefined : `\`${text}\``);

const isMarked = (marks: readonly Mark[], name: string): boolean => marks.some(({ type }) => type.name === name);

/** Writes words with one of their marks. */
const writerOf = (mark: Mark, marks: readonly Mark[]): ((span: Span) => string | undefined) => {
  const signs: Record<string, string> = { bold: "**", italic: isMarked(marks, "bold") ? "_" : "*", strike: "~~" };
  const sign = signs[mark.type.name];
  if (sign !== undefined) return signedWith(sign);
  if (mark.type.name === "link") return linkedTo(String(mark.attrs.href));
  return mark.type.name === "code" ? coded : taggedWith(mark);
};

/** Words with each of their marks in the one before it. Beside a mark inside are the signs of another, and no letter. */
const nested = (span: Span, marks: readonly Mark[]): string | undefined =>
  marks.reduceRight<string | undefined>((text, mark) => {
    const beside = mark === marks[0] ? span : { before: "", after: "" };
    return text === undefined ? undefined : writerOf(mark, marks)({ ...beside, text });
  }, span.text);

/** Whether a link is its own address, which is a link without brackets too. */
const isBare = ({ text, before, after }: Span): boolean => BARE_ADDRESS.test(text) && isSpace(before) && isAfterAddress(after);

const marked = (span: Span, marks: readonly [Mark, ...Mark[]]): string | undefined => {
  const [first, ...more] = marks;
  if (first.attrs.href === span.text) return more.length === 0 && isBare(span) ? span.text : undefined;
  const isWords = isMarked(marks, "code") || !SIGNS.test(span.text);
  return isWords && !/^\s|\s$/u.test(span.text) ? nested(span, marks) : undefined;
};

/** Text as it is in Markdown. A chip or a footnote is in brackets. */
const textOf = (node: Node): string => (isAtom(node) ? atomText(node) : node.textContent);

const spanOf = (node: Node, span: Span): string | undefined => {
  if (isAtom(node)) return node.marks.length === 0 ? span.text : undefined;
  const [first, ...more] = node.marks;
  if (first !== undefined) return marked(span, [first, ...more]);
  return SIGNS.test(span.text) || isTaken(span) ? undefined : span.text;
};

/** Whether no two marked spans touch, where Markdown would join or part them. */
const isApart = (spans: readonly Node[]): boolean => {
  let wasMarked = false;
  for (const span of spans) {
    const hasMark = span.marks.length > 0;
    if (wasMarked && hasMark) return false;
    wasMarked = hasMark;
  }
  return true;
};

/**
 * The words of a block as Markdown, when nothing in them can be read as anything else. The printer of Markdown takes
 * half a millisecond a block to find that out, which thousands of blocks add up to seconds.
 */
export const plainWords = (block: Node): string | undefined => {
  const spans = block.children;
  const texts = spans.map(textOf);
  const words = spans.map((node, at) => spanOf(node, { text: textOf(node), before: texts[at - 1]?.slice(-1) ?? "", after: (texts[at + 1] ?? "") + (texts[at + 2] ?? "") }));
  const all = words.join("");
  return all !== "" && isApart(spans) && words.every((each) => each !== undefined) && !LINE_SIGNS.test(all) ? all : undefined;
};

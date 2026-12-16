import type { FootnoteReference, Link, LinkReference, PhrasingContent, Text } from "mdast";
import type { Mark, Node } from "prosemirror-model";
import { lettersOf } from "../model/places.js";
import { LINK_PATTERN, type MarkName, schema } from "../model/schema.js";
import { cut } from "../model/text.js";
import { CHIP_PATTERN, chipFrom } from "./chips.js";
import { print } from "./dialect.js";
import { noteFrom, NOTES } from "./notes.js";
import { asText, type MarkdownReader, UNSUPPORTED } from "./reader.js";
import { tagsIn } from "./tags.js";

interface Span {
  reader: MarkdownReader;
  marks: readonly Mark[];
}

const BAD_LINK = "A link must start with https://, http://, mailto: or #";

const linkOf = (node: Link | LinkReference, { reader, marks }: Span): Node[] => {
  const href = node.type === "link" ? node.url : String(reader.addresses.get(node.identifier));
  if (!LINK_PATTERN.test(href)) return lettersOf(asText(node, { reader, why: BAD_LINK }), marks);
  const linked = schema.marks.link.create({ href }).addToSet(marks);
  return node.children.length === 0 ? lettersOf(href, linked) : spansOf(node.children, { reader, marks: linked });
};

const footnoteOf = (note: string, { marks }: Span): Node[] => [schema.nodes.footnote.create({ note }, null, marks)];

/** A chip, or what was written as it is when it is none. */
const chipOf = (markdown: string, { reader, marks }: Span): Node[] => {
  const chip = chipFrom(markdown);
  if (typeof chip !== "string") return [chip.mark(marks)];
  reader.notices.add(`${chip}, so this is plain text: ${cut(markdown, 60)}`);
  return lettersOf(markdown, marks);
};

/** Whether a chip in a text was written as one, and not with a backslash before it. */
const isWritten = (markdown: string, raw: string): boolean => raw.split(markdown).slice(0, -1).some((before) => !before.endsWith("\\"));

const chipsFrom = (text: string, { span, raw }: { span: Span; raw: string }): Node[] =>
  text.split(CHIP_PATTERN).flatMap((piece, at) => (at % 2 === 1 && isWritten(piece, raw) ? chipOf(piece, span) : lettersOf(piece, span.marks)));

const sliceOf = (source: string, { start = {}, end = {} }: { start?: { offset?: number | undefined }; end?: { offset?: number | undefined } } = {}): string =>
  source.slice(start.offset, end.offset);

/** A text with the chips in it and the footnotes that it names by the ids of their blocks. */
const lettersFrom = ({ value, position }: Text, span: Span): Node[] => {
  const raw = sliceOf(span.reader.source, position);
  return value
    .replaceAll("\n", " ")
    .split(NOTES)
    .flatMap((piece, at) => (at % 2 === 1 ? footnoteOf(piece, span) : chipsFrom(piece, { span, raw })));
};

const otherSpan = (node: Exclude<PhrasingContent, FootnoteReference>, span: Span): Node[] => {
  if (node.type === "link" || node.type === "linkReference") return linkOf(node, span);
  if (/^<br\s*\/?>/iu.test(print(node))) return lettersOf("\n", span.marks);
  return lettersOf(asText(node, { reader: span.reader, why: UNSUPPORTED }), span.marks);
};

const marked = (mark: MarkName, { reader, marks }: Span): Span => ({ reader, marks: schema.marks[mark].create().addToSet(marks) });

const styledOf = (node: PhrasingContent, span: Span): Node[] => {
  if (node.type === "strong") return spansOf(node.children, marked("bold", span));
  if (node.type === "emphasis") return spansOf(node.children, marked("italic", span));
  if (node.type === "delete") return spansOf(node.children, marked("strike", span));
  return node.type === "footnoteReference" ? footnoteOf(noteFrom(node), span) : otherSpan(node, span);
};

const spanOf = (node: PhrasingContent, span: Span): Node[] => {
  if (node.type === "text") return lettersFrom(node, span);
  if (node.type === "inlineCode") return lettersOf(node.value, marked("code", span).marks);
  return node.type === "break" ? lettersOf("\n", span.marks) : styledOf(node, span);
};

const spansOf = (nodes: PhrasingContent[], span: Span): Node[] => {
  const tags = tagsIn(nodes);
  const spans: Node[][] = [];
  let next = 0;
  for (const [at, node] of nodes.entries()) {
    const tag = tags.get(at);
    if (at >= next) {
      spans.push(tag === undefined ? spanOf(node, span) : spansOf(nodes.slice(at + 1, tag.end), { ...span, marks: tag.mark.addToSet(span.marks) }));
      next = (tag?.end ?? at) + 1;
    }
  }
  return spans.flat();
};

/** The words of a line of Markdown. */
export const wordsOf = (nodes: PhrasingContent[], reader: MarkdownReader): Node[] => spansOf(nodes, { reader, marks: [] });

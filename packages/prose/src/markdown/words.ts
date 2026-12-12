import type { FootnoteReference, Link, LinkReference, PhrasingContent } from "mdast";
import type { Mark, Node } from "prosemirror-model";
import { lettersOf } from "../model/places.js";
import { FOOTNOTE_LETTER, LINK_PATTERN, type MarkName, schema } from "../model/schema.js";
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

const footnoteOf = (note: string, { marks }: Span): Node[] => lettersOf(FOOTNOTE_LETTER, schema.mark("footnote", { note }).addToSet(marks));

/** Some text, and the footnotes that it names by the ids of their blocks. */
const lettersFrom = (text: string, span: Span): Node[] =>
  text
    .replaceAll("\n", " ")
    .split(NOTES)
    .flatMap((piece, at) => (at % 2 === 1 ? footnoteOf(piece, span) : lettersOf(piece, span.marks)));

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
  if (node.type === "text") return lettersFrom(node.value, span);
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

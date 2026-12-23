import { type AtomName, type BlockName, depthOf, type DocSchema, isKind, type MarkName, schema as base, type TablePart } from "@agentpages/prose";
import { AGENT, BLOCK_ATTRIBUTE } from "@agentpages/protocol";
import { type Attrs, type DOMOutputSpec, DOMSerializer, type Mark, type MarkSpec, type Node, type NodeSpec, Schema } from "prosemirror-model";
import { proposalsOf } from "./proposals.js";
import { TABLE_SHOWN } from "../tables/schema.js";
import { attrsOf, isFootnote, isToggle } from "./blocks.js";

export { DOMSerializer };

/** What every block says in the DOM: the id it is addressed by, and all that another editor needs to read it back. */
const placeOf = (block: Node): Attrs => {
  const { id, align } = attrsOf(block);
  return { [BLOCK_ATTRIBUTE]: id, "data-depth": depthOf(block), "data-align": align, ...proposalsOf(block) };
};

/** What sets the number of the first item of a list. The style sheet counts on from it. */
const startOf = (block: Node): Attrs => {
  const [{ start }, depth] = [attrsOf(block), depthOf(block)];
  return start === null ? {} : { "data-start": start, style: `counter-reset: at${depth} ${Number(start) - 1} at${depth + 1}` };
};

const boxOf = ({ attrs }: Node): DOMOutputSpec => [
  "span",
  { class: "checkbox", role: "checkbox", contenteditable: "false", "aria-label": "Done", "aria-checked": String(attrs.checked) },
];

const ARROW: DOMOutputSpec = ["span", { class: "arrow", role: "button", contenteditable: "false", "aria-label": "Open or close" }];

const NUMBER: DOMOutputSpec = ["span", { class: "back", role: "link", contenteditable: "false", "aria-label": "Back to the text" }];

const itemOf = (block: Node): DOMOutputSpec => {
  const attrs = { ...placeOf(block), "data-kind": attrsOf(block).kind };
  if (isToggle(block)) return ["li", attrs, ARROW, ["div", 0]];
  if (isFootnote(block)) return ["li", attrs, NUMBER, ["div", 0]];
  if (isKind(block, "check")) return ["li", { ...attrs, "data-checked": String(block.attrs.checked) }, boxOf(block), ["div", 0]];
  return ["li", { ...attrs, ...(isKind(block, "ordered") ? startOf(block) : {}) }, 0];
};

/** Where the element of a link opens it: never in place of the document. */
export const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" };

const TAGS: Record<string, string> = { paragraph: "p", quote: "blockquote" };

export const textOf = (block: Node): DOMOutputSpec => {
  const { kind, level, language } = attrsOf(block);
  const attrs = { ...placeOf(block), "data-kind": kind };
  if (kind === "heading") return [`h${Number(level)}`, attrs, 0];
  if (kind === "code") return ["pre", { ...attrs, "data-language": language }, ["code", 0]];
  const tag = TAGS[String(kind)];
  return tag === undefined ? itemOf(block) : [tag, attrs, 0];
};

/** A picture as another editor reads it back: the file it shows is its `data-file`. */
const pictureOf = (block: Node): DOMOutputSpec => {
  const { file, alt, caption, width } = attrsOf(block);
  const style = width === null ? {} : { style: `width: ${String(Number(width))}px` };
  return ["figure", { ...placeOf(block), ...style, "data-kind": "picture", "data-file": file, "data-alt": alt }, ["figcaption", String(caption)]];
};

const SHOWN: Record<Exclude<BlockName, "table">, Pick<NodeSpec, "toDOM" | "defining">> = {
  textblock: { defining: true, toDOM: textOf },
  divider: { toDOM: (block) => ["hr", placeOf(block)] },
  contents: { toDOM: (block) => ["nav", { ...placeOf(block), "data-kind": "contents", "aria-label": "Table of contents" }] },
  end: { toDOM: () => ["div", { hidden: "" }] },
  pending: { toDOM: (block) => ["div", { ...placeOf(block), "data-kind": "pending", "data-intent": attrsOf(block).intent }, String(block.attrs.intent)] },
  picture: { toDOM: pictureOf },
  embed: { toDOM: (block) => ["div", { ...placeOf(block), "data-kind": "embed", "data-url": attrsOf(block).url }] },
};

const NODES: Record<BlockName | TablePart | AtomName | "doc" | "text", NodeSpec> = {
  doc: { content: "block+" },
  textblock: { ...base.nodes.textblock.spec, ...SHOWN.textblock },
  divider: { ...base.nodes.divider.spec, ...SHOWN.divider },
  contents: { ...base.nodes.contents.spec, ...SHOWN.contents },
  pending: { ...base.nodes.pending.spec, ...SHOWN.pending },
  picture: { ...base.nodes.picture.spec, ...SHOWN.picture },
  embed: { ...base.nodes.embed.spec, ...SHOWN.embed },
  end: { ...base.nodes.end.spec, ...SHOWN.end },
  table: { ...base.nodes.table.spec, ...TABLE_SHOWN.table },
  row: { ...base.nodes.row.spec, ...TABLE_SHOWN.row },
  cell: { ...base.nodes.cell.spec, ...TABLE_SHOWN.cell },
  text: base.nodes.text.spec,
  footnote: { ...base.nodes.footnote.spec, toDOM: ({ attrs }) => ["sup", { "data-note": String(attrs.note) }] },
  date: { ...base.nodes.date.spec, toDOM: ({ attrs }) => ["span", { "data-chip": "date", "data-day": String(attrs.day) }] },
  mention: { ...base.nodes.mention.spec, toDOM: ({ attrs }) => ["span", { "data-chip": "mention", "data-id": String(attrs.id) }] },
  pick: { ...base.nodes.pick.spec, toDOM: ({ attrs }) => ["span", { "data-chip": "pick", "data-enum": String(attrs.enum), "data-option": String(attrs.option) }] },
  tab: { ...base.nodes.tab.spec, toDOM: ({ attrs }) => ["span", { "data-chip": "tab", "data-tab": String(attrs.tab) }] },
};

/** Who proposed some letters, for the style sheet and for a person who points at them. */
const suggestedBy = ({ attrs: { s, by, name } }: Mark): Attrs => ({ "data-s": String(s), "data-by": String(by), title: by === AGENT.id ? "The agent" : String(name ?? "Someone") });

const MARKS: Record<MarkName, MarkSpec> = {
  link: { ...base.marks.link.spec, toDOM: ({ attrs }) => ["a", { href: String(attrs.href), ...NEW_TAB }, 0] },
  underline: { ...base.marks.underline.spec, toDOM: () => ["u", 0] },
  highlight: { ...base.marks.highlight.spec, toDOM: ({ attrs }) => ["mark", { "data-color": String(attrs.color) }, 0] },
  color: { ...base.marks.color.spec, toDOM: ({ attrs }) => ["span", { "data-color": String(attrs.color) }, 0] },
  bold: { ...base.marks.bold.spec, toDOM: () => ["strong", 0] },
  italic: { ...base.marks.italic.spec, toDOM: () => ["em", 0] },
  strike: { ...base.marks.strike.spec, toDOM: () => ["s", 0] },
  code: { ...base.marks.code.spec, toDOM: () => ["code", 0] },
  comment: { ...base.marks.comment.spec, toDOM: ({ attrs }) => ["span", { "data-thread": String(attrs.thread) }, 0] },
  ins: { ...base.marks.ins.spec, toDOM: (mark) => ["ins", suggestedBy(mark), 0] },
  del: { ...base.marks.del.spec, toDOM: (mark) => ["del", suggestedBy(mark), 0] },
};

/** The schema of `@agentpages/prose`, as the editor shows it. A document to type in has a block to type in. */
export const schema: DocSchema = new Schema({ nodes: NODES, marks: MARKS });

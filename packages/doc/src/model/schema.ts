import { type Attrs, type AttributeSpec, type Node, type NodeSpec, Schema } from "prosemirror-model";
import { COLLECTION, LEVELS, LINK_PATTERN, LISTS } from "../kinds.js";

/** The node types of a document's blocks: the kinds of the type `doc`, where the kind `code` is `code-block`. */
export type BlockNodeName = "paragraph" | "quote" | "heading" | "list-item" | "code-block" | "divider";

export type MarkName = "bold" | "italic" | "code" | "link";

const oneOf = (values: readonly unknown[]): AttributeSpec => ({
  default: values[0],
  validate: (value: unknown) => {
    if (!values.includes(value)) throw new RangeError(`${String(value)} is not one of ${values.join(", ")}.`);
  },
});

/** A link that can run script is not one that the editor can hold. */
const href: AttributeSpec = {
  validate: (value: unknown) => {
    if (!LINK_PATTERN.test(String(value))) throw new RangeError(`${String(value)} is not a link.`);
  },
};

/** Where the element of a link opens it: never in place of the document. */
export const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" };

/** Where a block is:`index` is of its document, `depth` the number of its ancestors. A block that is new has no id. */
export const PLACE: Record<"id" | "depth" | "index", AttributeSpec> = { id: { default: "" }, depth: { default: 0 }, index: { default: "" } };

const domAttrs = ({ id, depth }: Attrs): Record<string, unknown> => ({ "data-agentpages-doc": `${COLLECTION}/${id}`, "data-depth": depth });

const blockSpec = ({ attrs, ...spec }: NodeSpec): NodeSpec => ({ group: "block", attrs: { ...PLACE, ...attrs }, ...spec });

/** A block of text. Its text is kept as it is, spaces and newlines too. */
const textBlock = (spec: NodeSpec): NodeSpec => blockSpec({ content: "text*", whitespace: "pre", ...spec });

/** The ProseMirror schema of a document: a flat list of blocks, each with its `id`, `depth` and `index`. */
export const schema: Schema<BlockNodeName | "doc" | "text", MarkName> = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: textBlock({ toDOM: ({ attrs }: Node) => ["p", domAttrs(attrs), 0] }),
    quote: textBlock({ defining: true, toDOM: ({ attrs }: Node) => ["blockquote", domAttrs(attrs), 0] }),
    heading: textBlock({
      defining: true,
      attrs: { level: oneOf(LEVELS) },
      toDOM: ({ attrs }: Node) => [`h${attrs.level}`, domAttrs(attrs), 0],
    }),
    "list-item": textBlock({
      defining: true,
      attrs: { list: oneOf(LISTS) },
      toDOM: ({ attrs }: Node) => ["li", { ...domAttrs(attrs), "data-list": String(attrs.list) }, 0],
    }),
    "code-block": textBlock({
      marks: "",
      code: true,
      defining: true,
      toDOM: ({ attrs }: Node) => ["pre", domAttrs(attrs), ["code", 0]],
    }),
    divider: blockSpec({ toDOM: ({ attrs }: Node) => ["hr", domAttrs(attrs)] }),
    text: {},
  },
  marks: {
    bold: { toDOM: () => ["strong", 0] },
    italic: { toDOM: () => ["em", 0] },
    code: { toDOM: () => ["code", 0] },
    link: { attrs: { href }, inclusive: false, toDOM: ({ attrs }) => ["a", { ...attrs, ...NEW_TAB }, 0] },
  },
});

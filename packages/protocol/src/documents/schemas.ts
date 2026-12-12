import * as v from "valibot";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, oneOf, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange, sealed } from "../common/seal.js";
import type { ExchangeSchemas, Schema } from "../common/validate.js";
import type { DocTools } from "./tools.js";
import type { DocContent, DocOp, DocTarget, DocView } from "./types.js";

const words = (description: string): Raw<string> => described(v.string(), description);

const quote = (description: string): Raw<string> => described(v.pipe(v.string(), v.regex(QUOTE_PATTERN)), description);

const TargetSchema: Raw<DocTarget> = oneOf("{ find, nth?, within? }, { blocks } or { root: true }", [
  closed({
    find: quote("Words of one block, quoted as they are. Case, spacing and quotation marks may differ."),
    nth: v.exactOptional(described(CountSchema, "Which of them, from 1, when the words are there more than once.")),
    within: v.exactOptional(words("The id of the block, or of the heading of the section, to look in.")),
  }),
  closed({ blocks: described(v.array(v.string()), "Ids of whole blocks, such as `k3f9a`. An item takes the items under it along.") }),
  closed({ root: described(v.literal(true), "The whole document.") }),
]);

const ContentSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [
  closed({
    markdown: words("Headings, lists, tasks, quotes, code, links, `---`. `::pending[Risks: what could slip]` keeps a place for a section you write later."),
  }),
  closed({ text: words("Words as they are, in line. In a replace they keep the style of those they reword.") }),
]);

const HASH = "For whole blocks, and for deleting all the words of one: the 8 digits after the id of each, as you read them. Refused when they do not match the block as it is now.";

const guard = {
  ifHash: v.exactOptional(described(v.union([v.string(), v.array(v.string())]), HASH)),
  force: v.exactOptional(described(v.boolean(), "In place of `ifHash`: whatever the blocks hold now may go.")),
};

const SIDE =
  "Next to it, or inside: `end` of a heading is the end of its section, of an item the end of what is under it, of `root` the end of the document.";

const OpSchema: Raw<DocOp> = v.variant("op", [
  closed({ op: v.literal("insert"), at: TargetSchema, side: described(v.picklist(["before", "after", "start", "end"]), SIDE), content: ContentSchema }),
  closed({ op: v.literal("replace"), target: TargetSchema, content: ContentSchema, ...guard }),
  closed({ op: v.literal("delete"), target: TargetSchema, ...guard }),
]);

const OpsSchema: Raw<DocOp[]> = v.array(OpSchema);

const kind = <K extends DocView["kind"]>(name: K, description: string): Raw<K> => described(v.literal(name), description);

const ViewSchema: Raw<DocView> = v.variant("kind", [
  closed({ kind: kind("outline", "Every block in one short line.") }),
  closed({ kind: kind("document", "Every block in full, as Markdown.") }),
  closed({ kind: kind("block", "One block with what is under it, or the section of a heading."), id: v.string() }),
  closed({ kind: kind("search", "Where some words are, numbered for `nth`."), text: quote("The words.") }),
]);

/** The ops of `doc_edit`, which are the form of an edit of the model `PROSE`. */
export const DocOpsSchema: Schema<DocOp[]> = sealed(OpsSchema);

/** The view of `doc_read`, which is the form of a view of the model `PROSE`. */
export const DocViewSchema: Schema<DocView> = sealed(ViewSchema);

export const DOC_TOOL_PARAMS: { readonly [T in keyof DocTools]: Raw<DocTools[T]["params"]> } = {
  doc_edit: v.object({ opId: UuidSchema, pageId: UuidSchema, ops: OpsSchema }),
  doc_read: v.object({ pageId: UuidSchema, view: ViewSchema }),
};

export const DOC_TOOL_SCHEMAS: ExchangeSchemas<DocTools> = {
  doc_edit: exchange(
    DOC_TOOL_PARAMS.doc_edit,
    v.object({ seq: CountSchema, revision: CountSchema, text: v.string(), notices: v.array(v.string()) }),
  ),
  doc_read: exchange(DOC_TOOL_PARAMS.doc_read, v.object({ revision: CountSchema, text: v.string() })),
};

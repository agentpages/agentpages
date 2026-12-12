import * as v from "valibot";
import { QUOTE_PATTERN } from "../common/patterns.js";
import { closed, CountSchema, described, oneOf, type Raw, UuidSchema } from "../common/schemas.js";
import { exchange, sealed } from "../common/seal.js";
import type { ExchangeSchemas, Schema } from "../common/validate.js";
import type { DocTools } from "./tools.js";
import type { DocContent, DocOp, DocTarget, DocView } from "./types.js";

const words = (description: string): Raw<string> => described(v.string(), description);

const SoughtSchema: Raw<string> = v.pipe(v.string(), v.regex(QUOTE_PATTERN));

const TargetSchema: Raw<DocTarget> = oneOf("{ find, nth?, within? }, { blocks } or { root: true }", [
  closed({
    find: described(SoughtSchema, "Words of one block, quoted as they are."),
    nth: v.exactOptional(described(CountSchema, "Which one, from 1, when they are there more than once.")),
    within: v.exactOptional(words("The id of a block, or of the heading of a section, to look in.")),
  }),
  closed({ blocks: described(v.array(v.string()), "Ids of whole blocks, such as `k3f9a`.") }),
  closed({ root: described(v.literal(true), "The whole document.") }),
]);

const ContentSchema: Raw<DocContent> = oneOf("{ markdown } or { text }", [
  closed({
    markdown: words("Headings, lists, tasks, quotes, code, links, `---`. `::pending[Risks: what could slip]` keeps a place for a section you write later."),
  }),
  closed({ text: words("Words in line. In a replace they keep the style of those they reword.") }),
]);

const HashSchema: Raw<string | string[]> = described(v.union([v.string(), v.array(v.string())]), "For whole blocks: the hash of each, as you read it.");

const ForceSchema: Raw<boolean> = described(v.boolean(), "In place of `ifHash`: whatever the blocks hold now may go.");

const guard = { ifHash: v.exactOptional(HashSchema), force: v.exactOptional(ForceSchema) };

const SIDE = "`end` of a heading is the end of its section.";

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
  closed({ kind: kind("search", "Where some words are, numbered for `nth`."), text: SoughtSchema }),
]);

/** The ops of `doc_edit`, which are the form of an edit of the model `PROSE`. */
export const DocOpsSchema: Schema<DocOp[]> = sealed(OpsSchema);

/** The view of `doc_read`, which is the form of a view of the model `PROSE`. */
export const DocViewSchema: Schema<DocView> = sealed(ViewSchema);

/** The parts that ops share, each once in the JSON Schema of `doc_edit`. */
export const DOC_EDIT_PARTS: Record<string, Raw<unknown>> = { target: TargetSchema, content: ContentSchema, hash: HashSchema, force: ForceSchema };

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

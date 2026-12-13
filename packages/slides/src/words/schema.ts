import { type ElementContent, isStyleName, type SlideWords, type Style, styleFault } from "@agentpages/deck";
import { LINK_PATTERN } from "@agentpages/prose";
import { ID_PATTERN } from "@agentpages/protocol";
import * as v from "valibot";

const fitting = (look: Record<string, string>): Style =>
  Object.fromEntries(Object.entries(look).filter(([name, value]) => isStyleName(name) && styleFault(name, value) === undefined));

/** A look, without what no element may have. */
const LookSchema: v.GenericSchema<Record<string, string>, Style> = v.pipe(v.record(v.string(), v.string()), v.transform(fitting));

const Mark = v.exactOptional(v.literal(true));

const WordsSchema = v.strictObject({
  text: v.string(),
  bold: Mark,
  italic: Mark,
  underline: Mark,
  strike: Mark,
  code: Mark,
  script: v.exactOptional(v.picklist(["super", "sub"])),
  href: v.exactOptional(v.pipe(v.string(), v.regex(LINK_PATTERN))),
  look: v.exactOptional(LookSchema),
});

const LineSchema = v.array(WordsSchema);

const Span = v.exactOptional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(100)));

const ItemSchema = v.strictObject({ depth: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(8)), ordered: v.boolean(), words: LineSchema, look: v.exactOptional(LookSchema) });

const CellSchema = v.strictObject({ header: v.boolean(), colspan: Span, rowspan: Span, classes: v.array(v.string()), style: LookSchema, words: LineSchema });

const ContentSchema = v.union([
  v.strictObject({ words: LineSchema }),
  v.strictObject({ items: v.array(ItemSchema) }),
  v.strictObject({ rows: v.array(v.array(CellSchema)) }),
  v.strictObject({ csv: v.string() }),
  v.strictObject({ svg: v.string() }),
]);

/** What the elements of one slide hold, by their ids, and the paragraphs of its notes. */
export interface WordsDocument {
  contents: Record<string, ElementContent>;
  notes: SlideWords[][];
}

export const SlideWordsSchema: v.GenericSchema<unknown, WordsDocument> = v.strictObject({
  contents: v.record(v.pipe(v.string(), v.regex(ID_PATTERN)), ContentSchema),
  notes: v.array(LineSchema),
});

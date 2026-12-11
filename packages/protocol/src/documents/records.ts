import { toJsonSchema } from "@valibot/to-json-schema";
import * as v from "valibot";
import { ID_PATTERN } from "../common/patterns.js";
import { closed, IdSchema, type Raw } from "../common/schemas.js";
import { sealed } from "../common/seal.js";
import type { Schema } from "../common/validate.js";
import type { JsonSchema } from "../types/types.js";
import { ENUMS, MAIN, MAIN_NAME, PEOPLE, TABS } from "./tools.js";
import type { DocColor, DocTab } from "./types.js";
import { DOC_COLORS } from "./values.js";

/** A tab beside `MAIN`, whose text is the document of `BODY` with its id. */
export interface DocTabData {
  name: string;
  /** Tabs come in the order of this number, then of their ids. */
  order: number;
  /** The tab it is under. */
  parent?: string;
}

/** A list of choices that every dropdown of it shares, by the id of each choice. */
export interface DocEnumData {
  name: string;
  options: { id: string; name: string; color?: DocColor }[];
}

/** Someone who opened a document, under the id of their `Actor`. Only they write it. */
export interface DocPersonData {
  name: string;
}

const NameSchema = v.pipe(v.string(), v.minLength(1), v.maxLength(100));

const TabSchema: Raw<DocTabData> = closed({ name: NameSchema, order: v.number(), parent: v.exactOptional(IdSchema) });

const EnumSchema: Raw<DocEnumData> = closed({
  name: NameSchema,
  options: v.pipe(v.array(closed({ id: IdSchema, name: NameSchema, color: v.exactOptional(v.picklist(DOC_COLORS)) })), v.maxLength(100)),
});

const PersonSchema: Raw<DocPersonData> = closed({ name: NameSchema });

export const DocTabDataSchema: Schema<DocTabData> = sealed(TabSchema);

export const DocEnumDataSchema: Schema<DocEnumData> = sealed(EnumSchema);

export const DocPersonDataSchema: Schema<DocPersonData> = sealed(PersonSchema);

/** A pattern as JSON Schema has it, which takes no flags. */
const patternOf: Parameters<typeof toJsonSchema>[1] = {
  target: "draft-2020-12",
  overrideAction: ({ valibotAction, jsonSchema }) => (valibotAction.type === "regex" ? { ...jsonSchema, pattern: ID_PATTERN.source } : undefined),
};

const jsonOf = (schema: Raw<unknown>): JsonSchema => ({ ...toJsonSchema(schema, patternOf) });

/** The JSON Schemas of the collections of a document beside its text. */
export const docCollections = (): Record<typeof TABS | typeof ENUMS | typeof PEOPLE, { schema: JsonSchema }> => ({
  [TABS]: { schema: jsonOf(TabSchema) },
  [ENUMS]: { schema: jsonOf(EnumSchema) },
  [PEOPLE]: { schema: jsonOf(PersonSchema) },
});

type Ordered = DocTab & Pick<DocTabData, "order">;

/** The tab a tab is under, if that one is a tab and not under it. */
const parentIn = (tabs: ReadonlyMap<string, Ordered>, tab: Ordered): string | undefined => {
  const seen = new Set<string>();
  for (let above = tabs.get(tab.parent ?? ""); above !== undefined && !seen.has(above.id); above = tabs.get(above.parent ?? "")) {
    if (above.id === tab.id) return undefined;
    seen.add(above.id);
  }
  return tabs.has(tab.parent ?? "") ? tab.parent : undefined;
};

const byOrder = (one: Ordered, other: Ordered): number => one.order - other.order || (one.id < other.id ? -1 : 1);

/** Tabs under a tab, or at the top, each followed by those under it. */
const underEach = (tabs: readonly DocTab[], parent?: string): DocTab[] =>
  tabs.flatMap((tab) => (tab.parent === parent ? [tab].concat(underEach(tabs, tab.id)) : []));

/** Every tab of a document, in order, each followed by those under it: `MAIN`, and one for each document of `TABS` there is, by its id. */
export const docTabs = (documents: readonly { id: string; data: DocTabData }[]): DocTab[] => {
  const all = new Map<string, Ordered>([[MAIN, { id: MAIN, name: MAIN_NAME, order: 0 }]]);
  for (const { id, data } of documents) all.set(id, { id, ...data });
  const tabs = [...all.values()].toSorted(byOrder).map((tab): DocTab => {
    const parent = parentIn(all, tab);
    return parent === undefined ? { id: tab.id, name: tab.name } : { id: tab.id, name: tab.name, parent };
  });
  return underEach(tabs);
};

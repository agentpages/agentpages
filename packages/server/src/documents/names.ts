import {
  type DocEnum,
  DocEnumDataSchema,
  type DocNames,
  type DocPerson,
  DocPersonDataSchema,
  type DocTab,
  type DocTabData,
  DocTabDataSchema,
  ENUMS,
  MAIN,
  MAIN_NAME,
  PEOPLE,
  type Schema,
  TABS,
  validate,
} from "@agentpages/protocol";
import type { Key, Reader } from "@agentpages/storage";
import type { Page } from "../pages/records.js";
import { type Deps, recordOf } from "../pipeline/index.js";
import { documentsPrefix, pageScope } from "../state/keys.js";

/** The most documents of one collection that names are read from. */
const MOST = 1000;

/** A stored document whose data has the shape that a document's collections give it. Another type may give it another. */
interface Named<T> {
  id: string;
  data: T;
  by: unknown;
}

const documentsOf = async <T>(tx: Reader, { scope, collection, schema }: { scope: Key; collection: string; schema: Schema<T> }): Promise<Named<T>[]> =>
  (await tx.scan({ prefix: documentsPrefix(scope, collection), limit: MOST })).flatMap(([, stored]) => {
    const { id, data, updatedBy } = recordOf(stored);
    const checked = validate(schema, data);
    return checked.ok ? [{ id: String(id), data: checked.value, by: updatedBy }] : [];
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

/** Every tab, in order: `MAIN` and each document of `TABS`. */
const tabsOf = (named: readonly Named<DocTabData>[]): DocTab[] => {
  const all = new Map<string, Ordered>([[MAIN, { id: MAIN, name: MAIN_NAME, order: 0 }]]);
  for (const { id, data } of named) all.set(id, { id, ...data });
  return [...all.values()].toSorted(byOrder).map((tab): DocTab => {
    const parent = parentIn(all, tab);
    return parent === undefined ? { id: tab.id, name: tab.name } : { id: tab.id, name: tab.name, parent };
  });
};

const isActor = (by: unknown, id: string): boolean => typeof by === "object" && by !== null && "id" in by && by.id === id && "kind" in by && by.kind === "viewer";

/** Of those named in `PEOPLE`, the ones who wrote their own name. */
const peopleOf = (named: readonly Named<{ name: string }>[]): DocPerson[] =>
  named.filter(({ id, by }) => isActor(by, id)).map(({ id, data: { name } }) => ({ id, name }));

/** What the chips of a document may point to, as its collections beside the text hold it now. */
export const namesOf = async (tx: Reader, { deps, page }: { deps: Deps; page: Page }): Promise<DocNames> => {
  const scope = pageScope(page.info.pageId);
  const [tabs, enums, people] = await Promise.all([
    documentsOf(tx, { scope, collection: TABS, schema: DocTabDataSchema }),
    documentsOf(tx, { scope, collection: ENUMS, schema: DocEnumDataSchema }),
    documentsOf(tx, { scope, collection: PEOPLE, schema: DocPersonDataSchema }),
  ]);
  return {
    tabs: tabsOf(tabs),
    enums: enums.map(({ id, data: { name, options } }): DocEnum => ({ id, name, options })),
    people: peopleOf(people),
    me: await deps.actors.viewerIdOf({ subject: page.owner, pageId: page.info.pageId }),
  };
};

import {
  type DocEnum,
  DocEnumDataSchema,
  type DocNames,
  type DocPerson,
  DocPersonDataSchema,
  type DocTabData,
  DocTabDataSchema,
  docTabs,
  ENUMS,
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

const isActor = (by: unknown, id: string): boolean => typeof by === "object" && by !== null && "id" in by && by.id === id && "kind" in by && by.kind === "viewer";

/** Of those named in `PEOPLE`, the ones who wrote their own name. */
const peopleOf = (named: readonly Named<{ name: string }>[]): DocPerson[] =>
  named.filter(({ id, by }) => isActor(by, id)).map(({ id, data: { name } }) => ({ id, name }));

/** The documents of `TABS` of a page. */
const tabRecordsOf = (tx: Reader, page: Page): Promise<Named<DocTabData>[]> =>
  documentsOf(tx, { scope: pageScope(page.info.pageId), collection: TABS, schema: DocTabDataSchema });

/** The `order` of a tab that comes after every other. */
export const nextOrder = async (tx: Reader, page: Page): Promise<number> => (await tabRecordsOf(tx, page)).reduce((last, { data }) => Math.max(last, data.order), 0) + 1;

/** What the chips of a document may point to, as its collections beside the text hold it now. */
export const namesOf = async (tx: Reader, { deps, page }: { deps: Deps; page: Page }): Promise<DocNames> => {
  const scope = pageScope(page.info.pageId);
  const [tabs, enums, people] = await Promise.all([
    tabRecordsOf(tx, page),
    documentsOf(tx, { scope, collection: ENUMS, schema: DocEnumDataSchema }),
    documentsOf(tx, { scope, collection: PEOPLE, schema: DocPersonDataSchema }),
  ]);
  return {
    tabs: docTabs(tabs),
    enums: enums.map(({ id, data: { name, options } }): DocEnum => ({ id, name, options })),
    people: peopleOf(people),
    me: await deps.actors.viewerIdOf({ subject: page.owner, pageId: page.info.pageId }),
  };
};

import type { CallResult, Follower, Identity, State } from "@agentpages/client";
import {
  type Cancel,
  type Commit,
  type DocEnum,
  DocEnumDataSchema,
  type DocPerson,
  DocPersonDataSchema,
  type DocTab,
  type DocTabData,
  DocTabDataSchema,
  docTabs,
  type Document,
  ENUMS,
  type Op,
  PEOPLE,
  type Schema,
  TABS,
  validate,
  type Viewer,
  type ViewerAccess,
} from "@agentpages/protocol";

/** What lives beside the text of a document: its tabs, its lists of choices, and the people who opened it. */
export interface Names {
  tabs: DocTab[];
  /** What each tab beside the first holds in `TABS`. */
  records: ReadonlyMap<string, DocTabData>;
  enums: DocEnum[];
  people: DocPerson[];
  /** The person who reads, unless they are anonymous. */
  viewer: Viewer | null;
}

/** The collections beside the text, kept equal to the Store's. */
export interface Shelf {
  names: () => Names;
  /** Calls `listen` once the names were read, and on every change of them. */
  watch: (listen: () => void) => Cancel;
  /** Whether the person may change the document. */
  canWrite: boolean;
  /** Changes documents of these collections, all or none. */
  commit: (ops: Op[]) => Promise<CallResult<Commit>>;
  close: () => void;
}

export interface ShelfPorts {
  state: State;
  access: ViewerAccess;
  identity?: Identity;
}

const keyOf = ({ collection, id }: Pick<Document, "collection" | "id">): string => `${collection}/${id}`;

const dataIn = <T>(documents: readonly Document[], [collection, schema]: [string, Schema<T>]): { id: string; data: T; document: Document }[] =>
  documents.flatMap((document) => {
    const checked = validate(schema, document.data);
    return document.collection === collection && checked.ok ? [{ id: document.id, data: checked.value, document }] : [];
  });

/** Only who wrote their own name is named by it. */
const isOwn = ({ id, updatedBy }: Document): boolean => updatedBy.kind === "viewer" && updatedBy.id === id;

const namesIn = (documents: readonly Document[], viewer: Viewer | null): Names => {
  const tabs = dataIn(documents, [TABS, DocTabDataSchema]);
  return {
    tabs: docTabs(tabs),
    records: new Map(tabs.map(({ id, data }) => [id, data])),
    enums: dataIn(documents, [ENUMS, DocEnumDataSchema]).map(({ id, data: { name, options } }) => ({ id, name, options })),
    people: dataIn(documents, [PEOPLE, DocPersonDataSchema]).filter(({ document }) => isOwn(document)).map(({ id, data: { name } }) => ({ id, name })),
    viewer,
  };
};

/** Puts the name of whoever reads among the people of the document, once it is not there. */
const introduced = (shelf: Shelf, viewer: Viewer | null): void => {
  const { name } = viewer ?? {};
  if (!shelf.canWrite || viewer === null || name === undefined || name === "" || shelf.names().people.some((person) => person.id === viewer.id && person.name === name)) return;
  void shelf.commit([{ op: "put", collection: PEOPLE, id: viewer.id, data: { name: name.slice(0, 100) } }]);
};

/** The documents beside the text, as the Store has them, and whether they were read. */
interface Kept {
  documents: Map<string, Document>;
  viewer: Viewer | null;
  ready: boolean;
  listeners: Set<() => void>;
}

const tell = ({ listeners }: Kept): void => {
  listeners.forEach((listen) => {
    listen();
  });
};

const followed = (kept: Kept, shelf: Shelf): Follower => ({
  reset: (all) => {
    kept.documents.clear();
    for (const document of all) kept.documents.set(keyOf(document), document);
    if (!kept.ready) introduced(shelf, kept.viewer);
    kept.ready = true;
    tell(kept);
  },
  apply: ({ changes }) => {
    for (const change of changes) if (change.document === null) kept.documents.delete(keyOf(change)); else kept.documents.set(keyOf(change), change.document);
    tell(kept);
  },
  current: () => {},
});

/** Learns who reads, and puts their name among the people once the documents were read. */
const learnWhoReads = async (kept: Kept, { shelf, identity }: { shelf: Shelf; identity: Identity }): Promise<void> => {
  const got = await identity.get();
  kept.viewer = got.ok ? got.value : null;
  if (!kept.ready) return;
  introduced(shelf, kept.viewer);
  tell(kept);
};

/** Follows the collections beside the text of a document, and says who reads it. */
export const createShelf = ({ state, access, identity }: ShelfPorts): Shelf => {
  const kept: Kept = { documents: new Map(), viewer: null, ready: false, listeners: new Set() };
  const stopping = { stop: () => {} };
  const shelf: Shelf = {
    canWrite: access === "write",
    names: () => namesIn([...kept.documents.values()], kept.viewer),
    watch: (listen) => {
      kept.listeners.add(listen);
      return () => {
        kept.listeners.delete(listen);
      };
    },
    commit: (ops) => state.commit({ scope: "page", ops }),
    close: () => {
      stopping.stop();
      kept.listeners.clear();
    },
  };
  stopping.stop = state.follow({ scope: "page", collections: [TABS, ENUMS, PEOPLE] }, followed(kept, shelf));
  if (identity !== undefined) void learnWhoReads(kept, { shelf, identity });
  return shelf;
};

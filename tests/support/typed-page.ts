import { declaring, publishing, put } from "./store.ts";

/** The requests that make `PAGE` a page of the type `deck`, whose first version declares these collections. */
const pageOfType = (collections: object): [string, unknown][] => [
  ["types_publish", { ...declaring("deck", 8), collections }],
  ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId: "deck", typeVersion: 1 } }],
];

/** `PAGE` as a page of a type that declares tasks of any shape. */
export const TYPED_PAGE: [string, unknown][] = pageOfType({ tasks: { schema: {} } });

/** `PAGE` as a page of a type whose tasks are a tree and whose labels are not. */
export const TREE_PAGE: [string, unknown][] = pageOfType({ tasks: { schema: {}, tree: true }, labels: { schema: {} } });

/** A put of a task under a parent, or as a root. */
export const node = (id: string, parent: string | null): Record<string, unknown> => put(id, { parent, index: "a" });

/** A delete of a task. */
export const remove = (id: string): Record<string, unknown> => ({ op: "delete", collection: "tasks", id });

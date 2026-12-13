import { declaring, publishing } from "./store.ts";

/** The requests that make `PAGE` a page of the type `deck`, whose first version declares these collections. */
export const pageOfType = (collections: object): [string, unknown][] => [
  ["types_publish", { ...declaring("deck", 8), collections }],
  ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 1 }), content: { kind: "type", typeId: "deck", typeVersion: 1 } }],
];

/** `PAGE` as a page of a type that declares tasks of any shape. */
export const TYPED_PAGE: [string, unknown][] = pageOfType({ tasks: { schema: {} } });

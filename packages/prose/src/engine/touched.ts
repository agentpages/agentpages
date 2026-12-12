import type { Node } from "prosemirror-model";
import * as Y from "yjs";
import { blockIn } from "./blocks.js";
import { blockAround, fragmentOf } from "./fold.js";

/** The table that a type is, or is in, if any. */
export const tableAround = (fragment: Y.XmlFragment, type: unknown): Y.XmlElement | undefined => {
  const block = blockAround(fragment, type);
  return block?.nodeName === "table" ? block : undefined;
};

/** The type that an item of an update is in, by what it names that the document holds. */
const typeNamedBy = (yjs: Y.Doc, { parent, origin, rightOrigin }: Y.Item): unknown => {
  const held = (id: Y.ID | null): Y.Item | Y.GC | undefined => (id !== null && id.clock < Y.getState(yjs.store, id.client) ? Y.getItem(yjs.store, id) : undefined);
  if (parent instanceof Y.ID) {
    const item = held(parent);
    return item instanceof Y.Item && item.content instanceof Y.ContentType ? item.content.type : undefined;
  }
  const beside = held(origin) ?? held(rightOrigin);
  return beside instanceof Y.Item ? beside.parent : undefined;
};

/** The items of the document that an update deletes. */
const deletedBy = (yjs: Y.Doc, { ds }: ReturnType<typeof Y.decodeUpdate>): unknown[] =>
  [...ds.clients].flatMap(([client, ranges]) =>
    ranges.flatMap(({ clock }) => (clock < Y.getState(yjs.store, client) ? [Y.getItem(yjs.store, Y.createID(client, clock))] : [])),
  );

/** The tables that an update changes, as the document holds them before it is merged. */
export const tablesBefore = (yjs: Y.Doc, update: Uint8Array): Node[] => {
  const fragment = fragmentOf(yjs);
  const decoded = Y.decodeUpdate(update);
  const types = [
    ...decoded.structs.flatMap((struct) => (struct instanceof Y.Item ? [typeNamedBy(yjs, struct)] : [])),
    ...deletedBy(yjs, decoded).map((item) => (item instanceof Y.Item ? item.parent : undefined)),
  ];
  const tables = new Set(types.flatMap((type) => tableAround(fragment, type) ?? []));
  return [...tables].map(blockIn);
};

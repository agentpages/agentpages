import type { LiveChange } from "@agentpages/protocol";
import type { Attrs, Node } from "prosemirror-model";
import * as Y from "yjs";
import { FRAGMENT, LOOK } from "../model/names.js";
import { schema } from "../model/schema.js";
import { blockIn, Unreadable } from "./blocks.js";

export const fragmentOf = (yjs: Y.Doc): Y.XmlFragment => yjs.getXmlFragment(FRAGMENT);

/** How the document looks: the attributes of its root. */
export const lookOf = (yjs: Y.Doc): Y.Map<string | number | boolean> => yjs.getMap(LOOK);

const lookIn = (yjs: Y.Doc): Attrs => {
  const look = lookOf(yjs).toJSON();
  const stray = Object.keys(look).find((key) => !Object.hasOwn(schema.topNodeType.spec.attrs ?? {}, key));
  if (stray !== undefined) throw new Unreadable(`A document has no look ${stray}.`);
  return look;
};

/** A live document as Yjs holds it. */
export const folded = (parts: readonly Uint8Array[]): Y.Doc => {
  const yjs = new Y.Doc();
  yjs.transact(() => {
    for (const part of parts) Y.applyUpdate(yjs, part);
  });
  return yjs;
};

const asElement = (found: Y.XmlElement | Y.XmlText | Y.XmlHook): Y.XmlElement => {
  if (found instanceof Y.XmlElement) return found;
  throw new Unreadable("A document has no text outside a block.");
};

/** The elements of the blocks of a document, in their order. */
export const elementsIn = (yjs: Y.Doc): Y.XmlElement[] => fragmentOf(yjs).toArray().map(asElement);

/**
 * The document that Yjs holds, a block for each element. It changes nothing: what cannot be read is an error, and
 * never removed. A merge of two documents can always be read, for every block is valid beside any other.
 */
export const documentIn = (yjs: Y.Doc): Node => {
  const doc = schema.node("doc", lookIn(yjs), elementsIn(yjs).map(blockIn));
  const stray = [...yjs.share.keys()].find((root) => root !== FRAGMENT && root !== LOOK);
  if (stray !== undefined) throw new Unreadable(`A document has no root ${stray}.`);
  doc.check();
  return doc;
};

/** What is done to a live document from now on. */
export const recorded = (yjs: Y.Doc): ((notices: string[]) => LiveChange | null) => {
  const updates: Uint8Array[] = [];
  yjs.on("update", (update: Uint8Array) => {
    updates.push(update);
  });
  return (notices) => (updates.length === 0 ? null : { update: Y.mergeUpdates(updates), state: Y.encodeStateAsUpdate(yjs), notices });
};

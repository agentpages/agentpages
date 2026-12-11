import type { LiveChange, LiveDocument, LiveVerdict, Model } from "@agentpages/protocol";
import * as Y from "yjs";
import { FRAGMENT } from "../model/names.js";
import { lostBy } from "./lost.js";

const fold = (parts: readonly Uint8Array[]): Y.Doc => {
  const doc = new Y.Doc();
  parts.forEach((part) => {
    Y.applyUpdate(doc, part);
  });
  return doc;
};

/** What an act on a document changes. */
const changeBy = (doc: Y.Doc, act: () => void): LiveChange | null => {
  const updates: Uint8Array[] = [];
  doc.on("update", (update: Uint8Array) => {
    updates.push(update);
  });
  act();
  return updates.length === 0 ? null : { update: Y.mergeUpdates(updates), state: Y.encodeStateAsUpdate(doc), notices: [] };
};

const keep = (doc: Y.Doc, text: string): void => {
  const [block, letters] = [new Y.XmlElement("textblock"), new Y.XmlText(text)];
  block.insert(0, [letters]);
  doc.getXmlFragment(FRAGMENT).push([block]);
};

const merged = ({ parts }: LiveDocument, update: Uint8Array): LiveChange | null => {
  const doc = fold(parts);
  const change = changeBy(doc, () => {
    const lost = lostBy(doc, update);
    if (lost !== "") keep(doc, lost);
  });
  if (doc.store.pendingStructs !== null || doc.store.pendingDs !== null) throw new Error("The update builds on one the document does not hold.");
  return change;
};

const refuse = (message: string): LiveVerdict<never> => ({ ok: false, refusal: { error: "InvalidParams", message } });

/** The interim model: people's updates alone. The engine replaces it. */
export const proseModel: Model = {
  state: ({ parts }) => Y.encodeStateAsUpdate(fold(parts)),
  merge: (document, update) => {
    try {
      return { ok: true, value: merged(document, update) };
    } catch (error) {
      return refuse(String(error));
    }
  },
  restore: ({ parts }, earlier) => {
    const doc = fold(parts);
    const body = doc.getXmlFragment(FRAGMENT);
    return changeBy(doc, () => {
      doc.transact(() => {
        body.delete(0, body.length);
        body.insert(0, fold(earlier).getXmlFragment(FRAGMENT).toArray().flatMap((block) => (block instanceof Y.XmlElement ? [block.clone()] : [])));
      });
    });
  },
  edit: () => refuse("No edits yet."),
  read: ({ parts }) => ({ ok: true, value: fold(parts).getXmlFragment(FRAGMENT).toString() }),
};

import type { LiveDocument, LiveModel, LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { malformed } from "./checked.js";
import { editOf, restoreOf } from "./editing.js";
import { readOf } from "./reading.js";
import { proseFiles } from "./files.js";
import { documentIn, folded, recorded } from "./fold.js";
import { merged } from "./lost.js";
import { repaired, writing } from "./repair.js";
import { once, type Suspect, suspectIn } from "./twice.js";

const isIncomplete = ({ store }: Y.Doc): boolean => store.pendingStructs !== null || store.pendingDs !== null;

/** What came with an update: the texts it lost, and what may be there twice. */
interface Arrival {
  lost: string[];
  suspect: Suspect;
}

/** What came of an update, or why it cannot be merged. */
const arrived = (yjs: Y.Doc, update: Uint8Array): LiveVerdict<Arrival> => {
  try {
    const suspect = suspectIn(yjs, update);
    const lost = merged(yjs, update);
    if (isIncomplete(yjs)) return malformed("The update builds on one that the document does not hold.");
    documentIn(yjs);
    return { ok: true, value: { lost, suspect } };
  } catch (error) {
    return malformed(`The update is not one of a document: ${String(error)}`);
  }
};

/** Leaves once what is there twice, and says so. */
const mended = (yjs: Y.Doc, [document, suspect]: [LiveDocument, Suspect]): string[] => {
  const notices: string[] = [];
  writing(yjs, [
    document,
    () => {
      notices.push(...once(yjs, suspect));
    },
  ]);
  return notices;
};

const mergeOf: LiveModel["merge"] = (document, update) => {
  const yjs = folded(document.parts);
  const before = documentIn(yjs);
  const change = recorded(yjs);
  const outcome = arrived(yjs, update);
  if (!outcome.ok) return outcome;
  const { lost, suspect } = outcome.value;
  const doubled = mended(yjs, [document, suspect]);
  return { ok: true, value: change([...doubled, ...repaired(yjs, { document, lost, before })]) };
};

const stateOf = ({ parts }: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(folded(parts));

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf, files: proseFiles };

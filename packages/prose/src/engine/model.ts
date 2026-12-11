import { DocEditingSchema, DocReadingSchema, type LiveDocument, type LiveVerdict, type LiveModel, type Schema, validate } from "@agentpages/protocol";
import * as Y from "yjs";
import { edit } from "../edit/edit.js";
import { read } from "../read/read.js";
import { documentIn, folded, recorded } from "./fold.js";
import { merged } from "./lost.js";
import { randomIn, repaired, writing } from "./repair.js";
import { once, type Suspect, suspectIn } from "./twice.js";
import { written } from "./write.js";

const malformed = (message: string): LiveVerdict<never> => ({ ok: false, refusal: { error: "InvalidParams", message } });

const checked = <T>(schema: Schema<T>, input: unknown): LiveVerdict<T> => {
  const result = validate(schema, input);
  if (result.ok) return result;
  const [{ message, path = [] }] = result.issues;
  return malformed([path.join("."), message].filter(Boolean).join(": "));
};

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

const editOf: LiveModel["edit"] = (document, asked) => {
  const editing = checked(DocEditingSchema, asked);
  if (!editing.ok) return editing;
  const yjs = folded(document.parts);
  const was = documentIn(yjs);
  const result = edit(was, { ...editing.value, random: randomIn(yjs, document) });
  if ("refusal" in result) return { ok: false, refusal: result.refusal };
  const { transform, text, notices } = result;
  const change = recorded(yjs);
  writing(yjs, [document, () => { written(yjs, [was, transform.doc]); }]);
  return { ok: true, value: { change: change([]), answer: { text, notices } } };
};

const restoreOf: LiveModel["restore"] = (document, earlier) => {
  const yjs = folded(document.parts);
  const change = recorded(yjs);
  const now = documentIn(yjs);
  writing(yjs, [document, () => { written(yjs, [now, documentIn(folded(earlier))]); }]);
  return change([]);
};

const readOf: LiveModel["read"] = ({ parts }, asked) => {
  const reading = checked(DocReadingSchema, asked);
  if (!reading.ok) return reading;
  const { view, names, since = [] } = reading.value;
  const doc = documentIn(folded(parts));
  const result = read(doc, view.kind === "since" ? { view, names, since: documentIn(folded(since)) } : { view, names });
  return "refusal" in result ? { ok: false, refusal: result.refusal } : { ok: true, value: result };
};

const stateOf = ({ parts }: LiveDocument): Uint8Array => Y.encodeStateAsUpdate(folded(parts));

/** The model of a document: Yjs updates, checked and repaired, which an agent edits and reads as Markdown. */
export const proseModel: LiveModel = { state: stateOf, merge: mergeOf, restore: restoreOf, edit: editOf, read: readOf };

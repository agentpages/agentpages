import type { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { keyOf, lettersIn, yjsOf } from "./again.js";
import { type Respanned, lettersOf, said } from "./cover.js";
import { stepsWritten } from "./moved.js";
import { TEXT } from "./names.js";
import { rootsOf } from "./roots.js";
import { spannedIn } from "./spans.js";
import { weightOf } from "./weight.js";
import { allWritten, AT_ONCE, type Writing } from "./writing.js";

/** The letters and markers of a text that suggestions add or remove. */
const suggestedIn = (text: Y.Text): Pick<Respanned, "id" | "gone">[] => {
  const [spansAt, rootOf] = [spannedIn(yjsOf(text)), rootsOf(yjsOf(text))];
  return lettersIn(text).map(({ id }) => ({ id: rootOf(id), gone: spansAt(id).filter(({ kind }) => kind === "ins" || kind === "del") }));
};

/**
 * Writes into a text what an editor did to accept or reject suggestions, and says which letters went with it: a Store
 * that has the opposite decision brings them back. All of it is one change. Returns whether copies went that the editor
 * still shows.
 */
export const decisionWritten = (text: Y.Text, [edits, { origin }]: [readonly Transform[], Pick<Writing, "origin">]): boolean =>
  yjsOf(text).transact(({ doc: yjs }) => {
    const suggested = suggestedIn(text);
    const isMore = stepsWritten(text, [edits, AT_ONCE]);
    const rootOf = rootsOf(yjs);
    const left = new Set(lettersIn(text).map(({ id }) => keyOf(rootOf(id))));
    for (const [span, ids] of lettersOf(suggested.filter(({ id }) => !left.has(keyOf(id))), "gone")) allWritten(yjs, [said(yjs, { span, ids, over: "gone" }), AT_ONCE]);
    return isMore;
  }, origin);

/**
 * Whether a decision on suggestions, and what undoes it, take no more than so many bytes each. It is made on a copy by the
 * same writer, for it cannot be made in parts.
 */
export const canDecide = (text: Y.Text, [edits, most]: [readonly Transform[], number]): boolean => {
  const copy = new Y.Doc();
  copy.clientID = yjsOf(text).clientID;
  Y.applyUpdate(copy, Y.encodeStateAsUpdate(yjsOf(text)));
  let bytes = 0;
  copy.on("update", (...[update, , , transaction]: [Uint8Array, unknown, Y.Doc, Y.Transaction]) => { bytes = Math.max(update.length, weightOf(transaction)); });
  decisionWritten(copy.getText(TEXT), [edits, {}]);
  return bytes <= most;
};

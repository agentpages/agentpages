import * as Y from "yjs";
import { againOf, type Letter, lettersIn, yjsOf } from "../model/again.js";
import { takenOut } from "../model/copies.js";
import { cutOut } from "../model/cover.js";
import { isWithin } from "../model/ranges.js";
import { rootsOf } from "../model/roots.js";
import { isRecord } from "../model/schema.js";
import { type Span, spanIn, spansOf } from "../model/spans.js";
import { allWritten, AT_ONCE } from "../model/writing.js";

/** What decisions took away. */
const takenIn = (yjs: Y.Doc): { span: Span; isTaken: (id: Y.ID) => boolean }[] =>
  [...spansOf(yjs).values()].map(spanIn).filter(({ over }) => over === "gone").map((span) => ({ span, isTaken: isWithin(span.runs) }));

/** The letters and markers that stand though a decision took them away: someone else moved them, or brought them back, meanwhile. */
const outlivedIn = (text: Y.Text): Letter[] => {
  const taken = takenIn(yjsOf(text));
  if (taken.length === 0) return [];
  const rootOf = rootsOf(yjsOf(text));
  return lettersIn(text).filter(({ id }) => taken.some(({ isTaken }) => isTaken(rootOf(id))));
};

/** Takes the letters and markers that a restore brought back out of the decisions that took them away. */
export const decisionsLifted = (text: Y.Text): void => {
  const [yjs, rootOf] = [yjsOf(text), rootsOf(yjsOf(text))];
  const ids = outlivedIn(text).map(({ id }) => rootOf(id));
  for (const { span } of takenIn(yjs)) allWritten(yjs, [cutOut(yjs, { span, ids, over: "gone" }), AT_ONCE]);
};

/** Whether an item is what can leave letters standing that a decision took away: the decision, or what says that they are written again. */
const isOfEither =
  (yjs: Y.Doc) =>
  ({ parent, parentSub }: Y.Item): boolean => {
    const said = spansOf(yjs).get(String(parentSub));
    return parent === againOf(yjs) || (isRecord(said) && said.over === "gone");
  };

/** Whether an update left something standing that a decision took away. */
export const isOutlivedBy = (text: Y.Text, brought: readonly Y.Item[]): boolean => brought.some(isOfEither(yjsOf(text))) && outlivedIn(text).length > 0;

/** Takes away what stands though a decision took it away. */
export const outlivedTaken = (text: Y.Text): void => {
  allWritten(yjsOf(text), [takenOut(text, outlivedIn(text)), AT_ONCE]);
};

import type { DeckEdited, DeckEditor, DeckOp, HeldDeck } from "@agentpages/protocol";
import { verdictOf } from "@agentpages/things";
import { changesText } from "./changes.js";
import { type DeckDocuments, Draft } from "./draft.js";
import { work } from "./ops.js";
import { viewOf } from "./read.js";
import { WORDS } from "./words.js";
import { inField, refusedFor, rewording } from "./refused.js";
import type { Bench } from "./targets.js";

/** Does an op. A refusal names it, and the field that is to blame. */
const doing = (bench: Bench, [op, opIndex]: [DeckOp, number]): void => {
  rewording(
    () => { inField(`ops[${String(opIndex)}] ${op.op}`, () => { work(bench, op); }); },
    (refusal) => ({ ...refusal, opIndex }),
  );
};

const edited = (draft: Draft, ops: readonly DeckOp[]): DeckEdited => {
  const was = draft.now;
  for (const [opIndex, op] of ops.entries()) doing({ draft, was }, [op, opIndex]);
  const text = changesText({ was, now: draft.now });
  if (text === "") throw refusedFor("no_change", "This changes nothing: the deck is already what the ops make it. If that is what you want, it is done.");
  return { writes: draft.writes, text, notices: [...draft.notices] };
};

/** What a Store with decks asks of the model: the ops and the views of `deck_edit` and `deck_read`. */
export const createDeckEditor = (documents: DeckDocuments): DeckEditor => {
  const open = (held: HeldDeck): Draft => new Draft(documents, held);
  return {
    words: WORDS,
    edit: (held, ops) => verdictOf(() => edited(open(held), ops)),
    read: (held, view) => verdictOf(() => viewOf(open(held).now, view)),
    changes: ({ was, now }) => changesText({ was: open(was).now, now: open(now).now }),
  };
};

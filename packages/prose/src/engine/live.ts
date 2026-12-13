import type { LiveChange, LiveEdited, LiveModel, LiveVerdict } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import type { Random } from "../model/ids.js";
import { changing, type Made, readIn, stateOf } from "./cache.js";
import { folded, recorded } from "./fold.js";
import { largeRowIn } from "./large.js";
import { mergeOf, writersOf } from "./merge.js";
import { randomIn, restored, writing } from "./repair.js";
import type { StrayIn } from "./unread.js";

/** What an edit makes of a text, what writes it, and what an agent is told. */
export interface ProseEdited {
  now: Node;
  write: (yjs: Y.Doc) => void;
  answer: unknown;
}

/** What makes a model of text: what of the format it has no use for, and what an agent asks of it. */
export interface ProseUse {
  strayIn: StrayIn;
  edit: (was: Node, asked: { edit: unknown; random: Random }) => LiveVerdict<ProseEdited>;
  read: (now: Node, view: unknown) => LiveVerdict<unknown>;
}

const editWith =
  (edit: ProseUse["edit"]): LiveModel["edit"] =>
  (document, { edit: asked, maxUpdateBytes }) => {
    const was = readIn(document);
    return changing(document, (yjs): [Made, LiveVerdict<LiveEdited>] => {
      const edited = edit(was, { edit: asked, random: randomIn(yjs, document) });
      if (!edited.ok) return [null, edited];
      const { now, write, answer } = edited.value;
      const tooLarge = largeRowIn({ was, now, maxUpdateBytes });
      if (tooLarge !== undefined) return [null, { ok: false, refusal: tooLarge }];
      const change = recorded(yjs);
      writing(yjs, [document, () => { write(yjs); }]);
      const made = change([]);
      return [made, { ok: true, value: { change: made, answer } }];
    });
  };

const restoreOf: LiveModel["restore"] = (document, earlier) => {
  const now = readIn(document);
  return changing(document, (yjs): [Made, LiveChange | null] => {
    const change = recorded(yjs);
    const past = folded(earlier);
    const made = change(restored(yjs, { document, now, past }));
    return [made, made];
  });
};

/** A model of text: Yjs updates, checked and repaired, in the one format that all text has. */
export const proseOf = ({ strayIn, edit, read }: ProseUse): LiveModel => ({
  state: stateOf,
  writers: writersOf,
  merge: mergeOf(strayIn),
  restore: restoreOf,
  edit: editWith(edit),
  read: (document, view) => read(readIn(document), view),
});

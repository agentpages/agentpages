import type { LiveChange, LiveModel, LiveVerdict } from "@agentpages/protocol";
import { arrived, malformed } from "./admit.js";
import { changing, type Made, peeked } from "./cache.js";
import { recorded } from "./fold.js";
import { repaired } from "./repair.js";
import { unfitIn } from "./unfit.js";
import type { StrayIn } from "./unread.js";
import { rewrites, writersIn } from "./writers.js";

const REWRITTEN: LiveVerdict<never> = {
  ok: false,
  refusal: { error: "InvalidParams", code: "writer_taken", message: "The document has other letters where the update has these: two editors write as one Yjs client." },
};

export const writersOf: LiveModel["writers"] = (document, update) => writersIn(peeked(document), update);

/** Merges an update into a document, and repairs what that leaves to mend. */
export const mergeOf = (strayIn: StrayIn): LiveModel["merge"] => (document, update) =>
  changing(document, (yjs): [Made, LiveVerdict<LiveChange | null>] => {
    if (rewrites(yjs, update)) return [null, REWRITTEN];
    const unfit = unfitIn(yjs, update);
    if (unfit !== undefined) return [null, malformed(unfit)];
    const change = recorded(yjs);
    const outcome = arrived(yjs, { update, strayIn });
    if (!outcome.ok) return ["spoiled", outcome];
    const made = change(repaired(yjs, { document, broken: outcome.value }));
    return [made, { ok: true, value: made }];
  });

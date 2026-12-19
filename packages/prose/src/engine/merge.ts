import type { LiveChange, LiveModel, LiveVerdict } from "@agentpages/protocol";
import { malformed } from "./admit.js";
import { arrived } from "./arrived.js";
import { changing, type Made, peeked } from "./cache.js";
import { namedBy } from "./claims.js";
import { recorded, textOf } from "./fold.js";
import { housedBefore } from "./housed.js";
import { repaired } from "./repair.js";
import { unfitIn } from "./unfit.js";
import { rewrites, writersIn } from "./writers.js";

const REWRITTEN: LiveVerdict<never> = {
  ok: false,
  refusal: { error: "InvalidParams", code: "writer_taken", message: "The document has other letters where the update has these: two editors write as one Yjs client." },
};

export const writersOf: LiveModel["writers"] = (document, update) => writersIn(peeked(document), update);

/** Merges an update into a document, and repairs what that leaves to mend. */
export const mergeOf: LiveModel["merge"] = (document, brought) =>
  changing(document, (yjs): [Made, LiveVerdict<LiveChange | null>] => {
    const { update } = brought;
    if (rewrites(yjs, update)) return [null, REWRITTEN];
    const unfit = unfitIn(yjs, update);
    if (unfit !== undefined) return [null, malformed(unfit)];
    const named = namedBy(yjs, brought);
    if ("fault" in named) return [null, malformed(named.fault)];
    const [change, housed] = [recorded(yjs), housedBefore(textOf(yjs), update)];
    const outcome = arrived(yjs, { document, brought, named: named.value });
    if (!outcome.ok) return [undefined, outcome];
    const made = change(repaired(yjs, { document, merged: outcome.value, housed }));
    return [outcome.value.claims.contest.opposed.length > 0 ? undefined : made, { ok: true, value: made }];
  });

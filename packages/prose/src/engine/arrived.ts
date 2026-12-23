import type { LiveBrought, LiveDocument, LiveVerdict } from "@agentpages/protocol";
import * as Y from "yjs";
import { faultBy, malformed } from "./admit.js";
import type { Attributed } from "./authors.js";
import { type Broken, brokenBy } from "./broken.js";
import { type FalseClaims, claimsIn, forgedIn } from "./claims.js";
import { unprovenIn } from "./copied.js";
import { textOf } from "./fold.js";
import { touchedBy } from "./touched.js";
import type { StrayIn } from "./unread.js";

/** An update, what it proposes in the name of someone else than its writer, and what the model has no use for. */
export interface Arriving {
  document: LiveDocument;
  brought: LiveBrought;
  named: readonly Attributed[];
  strayIn: StrayIn;
}

/** What a merge leaves to mend. */
export interface Merged extends Broken {
  claims: FalseClaims;
}

/** Merges an update. Returns what that leaves to mend, or why the document cannot have it, which is then spoiled. */
export const arrived = (yjs: Y.Doc, { document, brought: { update, by }, named, strayIn }: Arriving): LiveVerdict<Merged> =>
  yjs.transact((transaction) => {
    Y.applyUpdate(yjs, update);
    const touched = touchedBy(transaction);
    const fault = faultBy(yjs, { ...touched, strayIn });
    if (fault !== undefined) return malformed(fault);
    const unproven = unprovenIn(textOf(yjs), { document, by, touched });
    if (unproven === null) return malformed("The update is not one of a document: it says of letters written again that they are others than they read.");
    const claims = claimsIn(textOf(yjs), { touched, named, unproven });
    const refusal = forgedIn(claims);
    return refusal === undefined ? { ok: true, value: { ...brokenBy(yjs, touched), claims } } : { ok: false, refusal };
  });

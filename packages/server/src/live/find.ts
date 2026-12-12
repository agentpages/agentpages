import type { LiveDocument, LiveModel } from "@agentpages/protocol";
import type { Key, Reader } from "@agentpages/storage";
import { corrupt, type Deps, ok, type Outcome, recordOf, refuse } from "../pipeline/index.js";
import { type Held, heldIn } from "./edition.js";
import { folded } from "./fold.js";
import { type Edited, editionKey } from "./keys.js";

export interface FoundLive {
  held: Held;
  document: LiveDocument;
}

/** A live document as a revision left it, with who made the revision and when, as the storage holds them. */
export interface Past extends FoundLive {
  at: unknown;
  by: unknown;
}

export interface LivePlace extends Edited {
  scope: Key;
}

/** A live document as a revision left it. */
export const foundAt = async (tx: Reader, { scope, ...edited }: LivePlace): Promise<Outcome<Past>> => {
  const stored = (await tx.get(editionKey(scope, edited))) ?? {};
  const held = heldIn(stored);
  if (held === undefined) return refuse({ error: "NotFound", message: `The document does not exist at revision ${edited.revision}.` });
  const { at, by } = recordOf(stored);
  return ok({ held, at, by, document: await folded(tx, { scope, ...edited, held }) });
};

/** The model under which a document was saved. A Store that no longer has it cannot read the document. */
export const modelOf = ({ models }: Pick<Deps, "models">, name: string): LiveModel => models.get(name) ?? corrupt();

/** A live document, with its counter as its revision. */
export interface Sought extends LivePlace {
  /** The model of each live collection of the page. */
  models: ReadonlyMap<string, string>;
}

/** A live document as it is. One that does not exist has a session of its own, and its first revision is a checkpoint. */
export const found = async (tx: Reader, { deps, sought: { models, ...place } }: { deps: Deps; sought: Sought }): Promise<FoundLive> => {
  const now = await foundAt(tx, place);
  if (now.ok) return now.value;
  const session = deps.ids.id();
  return { held: { model: models.get(place.named.collection) ?? corrupt(), session, from: place.revision + 1, bytes: 0 }, document: { session, parts: [] } };
};

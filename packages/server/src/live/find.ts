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
  /** Whether the revision deleted the document, which keeps what it was made of. */
  deleted: boolean;
}

export interface LivePlace extends Edited {
  scope: Key;
}

const missing = (revision: number): Outcome<never> => refuse({ error: "NotFound", message: `The document does not exist at revision ${revision}. Read it without a revision to learn its latest one.` });

/** A live document as a revision left it, deleted or not. */
export const keptAt = async (tx: Reader, { scope, ...edited }: LivePlace): Promise<Outcome<Past>> => {
  const stored = (await tx.get(editionKey(scope, edited))) ?? {};
  const held = heldIn(stored);
  if (held === undefined) return missing(edited.revision);
  const { at, by, deleted } = recordOf(stored);
  return ok({ held, at, by, deleted: deleted === true, document: await folded(tx, { scope, ...edited, held }) });
};

/** A live document as a revision left it, which did not delete it. */
export const foundAt = async (tx: Reader, place: LivePlace): Promise<Outcome<Past>> => {
  const past = await keptAt(tx, place);
  return past.ok && past.value.deleted ? missing(place.revision) : past;
};

/** The model under which a document was saved. A Store that no longer has it cannot read the document. */
export const modelOf = ({ models }: Pick<Deps, "models">, name: string): LiveModel => models.get(name) ?? corrupt();

/** A live document, with its counter as its revision. */
export interface Sought extends LivePlace {
  /** The model of each live collection of the page. */
  models: ReadonlyMap<string, string>;
}

/** A live document as it is, with when it last changed, or null for one that never existed. */
export interface LivePresent extends FoundLive {
  at: unknown;
}

/**
 * A live document as it is, deleted or not: a deleted one keeps its session. One that never existed has a session of its
 * own, and its first revision is a checkpoint.
 */
export const found = async (tx: Reader, { deps, sought: { models, ...place } }: { deps: Deps; sought: Sought }): Promise<LivePresent> => {
  const now = await keptAt(tx, place);
  if (now.ok) return now.value;
  const session = deps.ids.id();
  return { held: { model: models.get(place.named.collection) ?? corrupt(), session, from: place.revision + 1, bytes: 0 }, document: { session, parts: [] }, at: null };
};

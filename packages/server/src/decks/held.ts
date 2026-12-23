import { type Commit, DATA, DECK, type DeckEditor, type HeldDeck, type LiveDocument, MAIN, SLIDES, TOOL_SCHEMAS, WORDS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { fileIdsOf } from "../files/ids.js";
import { found, keptAt } from "../live/find.js";
import type { Models } from "../live/other-page.js";
import type { Page } from "../pages/records.js";
import { countIn, type Deps, inTurn, parsed } from "../pipeline/index.js";
import { type DocumentId, documentsPrefix, pageScope, revisionKey } from "../state/keys.js";

const ALL = Number.MAX_SAFE_INTEGER;

/** A deck to be read, and what reads it. */
export interface Holding {
  deps: Deps;
  page: Page;
  models: Models;
  editor: DeckEditor;
}

const scopeOf = ({ page }: Holding): string => pageScope(page.info.pageId);

const documentNow = async (tx: Reader, { holding, named }: { holding: Holding; named: DocumentId }): Promise<LiveDocument> => {
  const { deps, models } = holding;
  const scope = scopeOf(holding);
  const revision = countIn(await tx.get(revisionKey(scope, named)), "revision");
  const { document } = await found(tx, { deps, sought: { scope, named, revision, models } });
  return document;
};

/** The id that a key ends in. */
const idIn = ([key]: [string, unknown]): string => key.slice(key.lastIndexOf("/") + 1);

/** Every live document of a collection, by its id. */
const liveNow = async (tx: Reader, { holding, collection }: { holding: Holding; collection: string }): Promise<Map<string, LiveDocument>> => {
  const rows = await tx.scan({ prefix: documentsPrefix(scopeOf(holding), collection), limit: ALL });
  return new Map(await inTurn(rows, async (row): Promise<[string, LiveDocument]> => [idIn(row), await documentNow(tx, { holding, named: { collection, id: idIn(row) } })]));
};

const dataNow = async (tx: Reader, holding: Holding): Promise<HeldDeck["data"]> => {
  const rows = await tx.scan({ prefix: documentsPrefix(scopeOf(holding), DATA), limit: ALL });
  const { documents } = parsed(TOOL_SCHEMAS.state_list.result, { documents: rows.map(([, document]) => document), seq: 0 });
  return new Map(documents.map(({ id, data }) => [id, data]));
};

/** Every document of a deck as it is, with what else says what its slides may hold. */
export const heldNow = async (tx: Reader, holding: Holding): Promise<HeldDeck> => ({
  deck: await documentNow(tx, { holding, named: { collection: DECK, id: MAIN } }),
  slides: await liveNow(tx, { holding, collection: SLIDES }),
  words: await liveNow(tx, { holding, collection: WORDS }),
  data: await dataNow(tx, holding),
  files: new Set(await fileIdsOf(tx, holding.page.info.pageId)),
});

/** The first change of each document in some commits. */
const firstChanges = (commits: readonly Commit[]): (DocumentId & { revision: number })[] => {
  const first = new Map<string, DocumentId & { revision: number }>();
  for (const change of commits.flatMap(({ changes }) => changes)) {
    const key = `${change.collection}/${change.id}`;
    if (!first.has(key)) first.set(key, change);
  }
  return [...first.values()];
};

/** A document as it was before a change. None when there was none. */
const documentBefore = async (tx: Reader, { scope, change: { revision, ...named } }: { scope: string; change: DocumentId & { revision: number } }): Promise<LiveDocument | undefined> => {
  const kept = await keptAt(tx, { scope, named, revision: revision - 1 });
  return kept.ok && !kept.value.deleted ? kept.value.document : undefined;
};

/** The live documents of a collection as they were before some changes, from what they are now. */
const liveBefore = async (tx: Reader, { scope, now, changes }: { scope: string; now: ReadonlyMap<string, LiveDocument>; changes: readonly (DocumentId & { revision: number })[] }): Promise<Map<string, LiveDocument>> => {
  const before = new Map(now);
  await inTurn(changes, async (change) => {
    const was = await documentBefore(tx, { scope, change });
    if (was === undefined) before.delete(change.id);
    else before.set(change.id, was);
  });
  return before;
};

/**
 * A deck as it was before some commits, from what it is now. The rows of a chart and the source of a drawing have no
 * history: of an element that held others, nothing is known of what those were.
 */
export const heldBefore = async (tx: Reader, { holding, now, commits }: { holding: Holding; now: HeldDeck; commits: readonly Commit[] }): Promise<HeldDeck> => {
  const [all, scope] = [firstChanges(commits), scopeOf(holding)];
  const changesOf = (collection: string): typeof all => all.filter((change) => change.collection === collection);
  const slides = await liveBefore(tx, { scope, now: now.slides, changes: changesOf(SLIDES) });
  const words = await liveBefore(tx, { scope, now: now.words, changes: changesOf(WORDS) });
  const data = new Map(now.data);
  for (const { id } of changesOf(DATA)) data.delete(id);
  const [shared] = changesOf(DECK);
  const deck = shared === undefined ? now.deck : await documentBefore(tx, { scope, change: shared });
  return { ...now, slides, words, data, deck: deck ?? { ...now.deck, parts: [] } };
};

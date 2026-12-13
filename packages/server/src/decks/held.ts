import { type Commit, DECK, type DeckEditor, type HeldDeck, type LiveDocument, MAIN, SLIDES, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { infosPrefix } from "../files/keys.js";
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

/** Every document of a deck as it is, with what else says what its slides may hold. */
export const heldNow = async (tx: Reader, holding: Holding): Promise<HeldDeck> => {
  const [scope, files] = [scopeOf(holding), infosPrefix(holding.page.info.pageId)];
  const rowsIn = (prefix: string): ReturnType<Reader["scan"]> => tx.scan({ prefix, limit: ALL });
  const [slides, words, stored] = [await rowsIn(documentsPrefix(scope, SLIDES)), await rowsIn(documentsPrefix(scope, holding.editor.words)), await rowsIn(files)];
  const { documents } = parsed(TOOL_SCHEMAS.state_list.result, { documents: words.map(([, document]) => document), seq: 0 });
  return {
    deck: await documentNow(tx, { holding, named: { collection: DECK, id: MAIN } }),
    slides: new Map(await inTurn(slides, async (row): Promise<[string, LiveDocument]> => [idIn(row), await documentNow(tx, { holding, named: { collection: SLIDES, id: idIn(row) } })])),
    words: new Map(documents.map(({ id, data }) => [id, data])),
    files: new Set(stored.map(idIn)),
  };
};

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

/**
 * A deck as it was before some commits, from what it is now. What the elements hold has no history: of a slide that they
 * changed, nothing is known of what its elements held.
 */
export const heldBefore = async (tx: Reader, { holding, now, commits }: { holding: Holding; now: HeldDeck; commits: readonly Commit[] }): Promise<HeldDeck> => {
  const [slides, words, scope] = [new Map(now.slides), new Map(now.words), scopeOf(holding)];
  const changes = firstChanges(commits);
  for (const { id } of changes.filter(({ collection }) => collection === holding.editor.words)) words.delete(id);
  await inTurn(changes.filter(({ collection }) => collection === SLIDES), async (change) => {
    const was = await documentBefore(tx, { scope, change });
    if (was === undefined) slides.delete(change.id);
    else slides.set(change.id, was);
  });
  const shared = changes.find(({ collection }) => collection === DECK);
  const deck = shared === undefined ? now.deck : await documentBefore(tx, { scope, change: shared });
  return { ...now, slides, words, deck: deck ?? { ...now.deck, parts: [] } };
};

import type { DocNames, Thread, ThreadAnchor } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { namesOf } from "../documents/names.js";
import { found, modelOf } from "../live/find.js";
import type { Page } from "../pages/records.js";
import { countIn, type Deps } from "../pipeline/index.js";
import { pageScope, revisionKey } from "../state/keys.js";
import { liveModels } from "../types/conform.js";

/** The words that carry each thread in one live document of a page. */
const anchorsIn = async (tx: Reader, { deps, page, named, names }: { deps: Deps; page: Page; named: ThreadAnchor; names: DocNames }): Promise<Record<string, string>> => {
  const models = await liveModels(tx, page);
  const model = models.get(named.collection);
  if (model === undefined) return {};
  const scope = pageScope(page.info.pageId);
  const revision = countIn(await tx.get(revisionKey(scope, named)), "revision");
  const { document } = await found(tx, { deps, sought: { scope, named, revision, models } });
  return modelOf(deps, model).anchors(document, names);
};

const keyOf = ({ collection, id }: ThreadAnchor): string => `${collection}/${id}`;

/** Section 5.4 of the spec: threads on documents with the words that carry them now, read once a document. */
export const withWords = async (tx: Reader, { deps, page, threads }: { deps: Deps; page: Page; threads: Thread[] }): Promise<Thread[]> => {
  const named = new Map(threads.flatMap(({ anchor }) => (anchor === undefined ? [] : [[keyOf(anchor), anchor] as const])));
  if (named.size === 0) return threads;
  const names = await namesOf(tx, { deps, page });
  const words = new Map(await Promise.all([...named].map(async ([key, anchor]) => [key, await anchorsIn(tx, { deps, page, named: anchor, names })] as const)));
  return threads.map((thread) => {
    const now = thread.anchor === undefined ? undefined : words.get(keyOf(thread.anchor))?.[thread.id];
    return now === undefined ? thread : { ...thread, words: now };
  });
};

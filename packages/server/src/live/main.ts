import { BOARD, BODY, MAIN, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import type { Page } from "../pages/records.js";
import { ok, type Outcome } from "../pipeline/index.js";
import type { DocumentId } from "../state/keys.js";
import { liveModels } from "../types/conform.js";
import { notThe } from "./other-page.js";

/** What a page is that is one live document. */
type Kind = "document" | "board";

/** The collection that makes a page one, and its model. */
const KINDS: Record<Kind, { collection: string; model: string }> = {
  document: { collection: BODY, model: PROSE },
  board: { collection: BOARD, model: BOARD },
};

/** The one live document of a page of a kind, among those of the page. */
export const mainOf = async (tx: Reader, { page, sought }: { page: Page; sought: Kind }): Promise<Outcome<DocumentId>> => {
  const { collection, model } = KINDS[sought];
  const models = await liveModels(tx, page);
  return models.get(collection) === model ? ok({ collection, id: MAIN }) : notThe(tx, { page, models, sought });
};

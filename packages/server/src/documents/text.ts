import { BODY, MAIN, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { notThe } from "../live/other-page.js";
import type { Page } from "../pages/records.js";
import { ok, type Outcome } from "../pipeline/index.js";
import type { DocumentId } from "../state/keys.js";
import { liveModels } from "../types/conform.js";

/** The text of a document, among the live documents of its page. */
const TEXT: DocumentId = { collection: BODY, id: MAIN };

/** The text of a page that is a document. */
export const textOf = async (tx: Reader, page: Page): Promise<Outcome<DocumentId>> => {
  const models = await liveModels(tx, page);
  return models.get(BODY) === PROSE ? ok(TEXT) : notThe(tx, { page, models, sought: "document" });
};

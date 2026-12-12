import { BODY, MAIN, type PageContent, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { currentContent, type Page } from "../pages/records.js";
import { countIn, ok, type Outcome, refuse } from "../pipeline/index.js";
import { type DocumentId, pageScope, revisionKey } from "../state/keys.js";
import { liveModels } from "../types/conform.js";

/** The text of a document, among the live documents of its page. */
const TEXT: DocumentId = { collection: BODY, id: MAIN };

const insteadOf = (content: PageContent): string =>
  content.kind === "html"
    ? "pageId: this page is HTML, not a document. Read it with pages_get and change it with pages_publish."
    : `pageId: this page is of the type ${content.typeId}, which is no document. Read it with state_list and change it with state_commit.`;

/** The text of a page that is a document. */
export const textOf = async (tx: Reader, page: Page): Promise<Outcome<DocumentId>> => {
  const models = await liveModels(tx, page);
  if (models.get(BODY) === PROSE) return ok(TEXT);
  return refuse({ error: "InvalidParams", message: insteadOf(await currentContent(tx, page)) });
};

/** The revision a live document of a page is at. */
export const revisionOf = async (tx: Reader, { page, named }: { page: Page; named: DocumentId }): Promise<number> =>
  countIn(await tx.get(revisionKey(pageScope(page.info.pageId), named)), "revision");

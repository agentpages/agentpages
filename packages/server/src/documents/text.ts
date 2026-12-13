import type { Reader } from "@agentpages/storage";
import { mainOf } from "../live/main.js";
import type { Page } from "../pages/records.js";
import { countIn, type Outcome } from "../pipeline/index.js";
import { type DocumentId, pageScope, revisionKey } from "../state/keys.js";

/** The text of a page that is a document. */
export const textOf = (tx: Reader, page: Page): Promise<Outcome<DocumentId>> => mainOf(tx, { page, sought: "document" });

/** The revision a live document of a page is at. */
export const revisionOf = async (tx: Reader, { page, named }: { page: Page; named: DocumentId }): Promise<number> =>
  countIn(await tx.get(revisionKey(pageScope(page.info.pageId), named)), "revision");

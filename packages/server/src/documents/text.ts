import type { Reader } from "@agentpages/storage";
import { mainOf } from "../live/main.js";
import type { Page } from "../pages/records.js";
import type { Outcome } from "../pipeline/index.js";
import type { DocumentId } from "../state/keys.js";

/** The text of a page that is a document. */
export const textOf = (tx: Reader, page: Page): Promise<Outcome<DocumentId>> => mainOf(tx, { page, sought: "document" });

import { BOARD, BODY, DECK, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { currentContent, type Page } from "../pages/records.js";
import { type Outcome, refuse } from "../pipeline/index.js";

/** The model of each live collection of a page. */
export type Models = ReadonlyMap<string, string>;

/** What an agent calls to read and to change a page of a type. */
const toolsFor = (models: Models): { read: string; change: string } => {
  if (models.get(BODY) === PROSE) return { read: "doc_read", change: "doc_edit" };
  if (models.get(BOARD) === BOARD) return { read: "board_read", change: "board_edit" };
  return models.get(DECK) === DECK ? { read: "deck_read", change: "deck_edit" } : { read: "state_list", change: "state_commit" };
};

/** Refuses a page that is not what a tool is for, and says what to call instead. */
export const notThe = async (tx: Reader, { page, models, sought }: { page: Page; models: Models; sought: "document" | "deck" | "board" }): Promise<Outcome<never>> => {
  const content = await currentContent(tx, page);
  if (content.kind === "html") return refuse({ error: "InvalidParams", message: `pageId: this page is HTML, not a ${sought}. Read it with pages_get and change it with pages_publish.` });
  const { read, change } = toolsFor(models);
  return refuse({ error: "InvalidParams", message: `pageId: this page is of the type ${content.typeId}, which is no ${sought}. Read it with ${read} and change it with ${change}.` });
};

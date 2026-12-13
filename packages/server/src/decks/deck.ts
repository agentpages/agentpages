import { DECK, type PageContent, SLIDE, SLIDES } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { currentContent, type Page } from "../pages/records.js";
import { ok, type Outcome, refuse } from "../pipeline/index.js";
import { liveModels } from "../types/conform.js";

/** The model of each live collection of a page. */
export type Models = ReadonlyMap<string, string>;

const insteadOf = (content: PageContent): string => {
  if (content.kind === "html") return "This page is HTML, not a deck. Read it with pages_get and change it with pages_publish.";
  return `This page is of the type ${content.typeId}, which is no deck. ${content.typeId === "doc" ? "Read it with doc_read and change it with doc_edit" : "Read it with state_list and change it with state_commit"}.`;
};

/** The models of a page that is a deck. */
export const deckModels = async (tx: Reader, page: Page): Promise<Outcome<Models>> => {
  const models = await liveModels(tx, page);
  if (models.get(DECK) === DECK && models.get(SLIDES) === SLIDE) return ok(models);
  return refuse({ error: "InvalidParams", message: insteadOf(await currentContent(tx, page)) });
};

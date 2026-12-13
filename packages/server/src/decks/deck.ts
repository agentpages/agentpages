import { DECK, SLIDE, SLIDES } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { type Models, notThe } from "../live/other-page.js";
import type { Page } from "../pages/records.js";
import { ok, type Outcome } from "../pipeline/index.js";
import { liveModels } from "../types/conform.js";

/** The models of a page that is a deck. */
export const deckModels = async (tx: Reader, page: Page): Promise<Outcome<Models>> => {
  const models = await liveModels(tx, page);
  return models.get(DECK) === DECK && models.get(SLIDES) === SLIDE ? ok(models) : notThe(tx, { page, models, sought: "deck" });
};

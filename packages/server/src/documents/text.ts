import { BODY, type DocNames, type PageContent, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { currentContent, type Page } from "../pages/records.js";
import { type Deps, ok, type Outcome, refuse } from "../pipeline/index.js";
import type { DocumentId } from "../state/keys.js";
import { liveModels } from "../types/conform.js";
import { namesOf } from "./names.js";

const insteadOf = (content: PageContent): string =>
  content.kind === "html"
    ? "This page is HTML, not a document. Read it with pages_get and change it with pages_publish."
    : `This page is of the type ${content.typeId}, which is no document. Read it with state_list and change it with state_commit.`;

/** The text of one tab of a document, and what its chips may name. */
export interface TabText {
  named: DocumentId;
  names: DocNames;
}

const tabIn = (names: DocNames, tab: string): Outcome<TabText> => {
  if (names.tabs.some(({ id }) => id === tab)) return ok({ named: { collection: BODY, id: tab }, names });
  const tabs = names.tabs.map(({ id, name }) => `${id} (${name})`).join(", ");
  return refuse({ error: "InvalidParams", code: "tab_none", message: `There is no tab ${tab}. The tabs are ${tabs}. To make one, put a document in the collection tabs with state_commit.` });
};

/** A tab of a page that is a document. */
export const tabOf = async (tx: Reader, { deps, page, tab }: { deps: Deps; page: Page; tab: string }): Promise<Outcome<TabText>> => {
  const models = await liveModels(tx, page);
  if (models.get(BODY) !== PROSE) return refuse({ error: "InvalidParams", message: insteadOf(await currentContent(tx, page)) });
  return tabIn(await namesOf(tx, { deps, page }), tab);
};

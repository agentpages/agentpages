import { BODY, type DocNames, PROSE } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { mainOf } from "../live/main.js";
import { shown } from "../live/read.js";
import type { Page } from "../pages/records.js";
import { type Deps, ok, type Outcome, refuse } from "../pipeline/index.js";
import type { DocumentId } from "../state/keys.js";
import { liveModels } from "../types/conform.js";
import { namesOf } from "./names.js";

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

/** The tab of a document that has a block. Nothing when none has it, or when the page is no document. */
export const tabWith = async (tx: Reader, { deps, page, block }: { deps: Deps; page: Page; block: string }): Promise<string | undefined> => {
  const models = await liveModels(tx, page);
  if (models.get(BODY) !== PROSE) return undefined;
  const names = await namesOf(tx, { deps, page });
  const reads = await Promise.all(names.tabs.map(({ id }) => shown(tx, { deps, page, named: { collection: BODY, id }, view: { view: { kind: "block", id: block }, names } })));
  return names.tabs[reads.findIndex(({ ok: has }) => has)]?.id;
};

/** A tab of a page that is a document. */
export const tabOf = async (tx: Reader, { deps, page, tab }: { deps: Deps; page: Page; tab: string }): Promise<Outcome<TabText>> => {
  const checked = await mainOf(tx, { page, sought: "document" });
  return checked.ok ? tabIn(await namesOf(tx, { deps, page }), tab) : checked;
};

import type { DocView } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { foundAt } from "../live/find.js";
import type { Page } from "../pages/records.js";
import { ok, type Outcome } from "../pipeline/index.js";
import { pageScope } from "../state/keys.js";
import type { TabText } from "./text.js";

/** What the model reads beside a view: the tab as the revision of a `since` view left it. */
export const sinceOf = async (tx: Reader, { page, view, tab }: { page: Page; view: DocView; tab: TabText }): Promise<Outcome<{ since?: readonly Uint8Array[] }>> => {
  if (view.kind !== "since") return ok({});
  if (view.revision === 0) return ok({ since: [] });
  const then = await foundAt(tx, { scope: pageScope(page.info.pageId), named: tab.named, revision: view.revision });
  return then.ok ? ok({ since: then.value.document.parts }) : then;
};


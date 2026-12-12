import { insteadOf, type Scope } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import type { Principal } from "../access/principal.js";
import type { Page } from "../pages/records.js";
import type { Refusal } from "../pipeline/index.js";
import { collectionsOf, liveModels } from "../types/conform.js";

interface Asking {
  page: Page;
  principal: Principal;
  params: { scope: Scope; collection: string };
}

const NO_HISTORY = "state_get returns a document as it is now, and state_commits what changed.";

/**
 * Why an agent cannot read a collection of a page: the type of the page has none of that name. A view gets an empty
 * list, for it may be older than its type.
 */
export const undeclared = async (tx: Reader, { page, principal, params: { collection } }: Asking): Promise<Refusal | undefined> => {
  const declared = principal.kind === "agent" ? await collectionsOf(tx, page) : undefined;
  if (declared === undefined || Object.hasOwn(declared.collections, collection)) return undefined;
  return { error: "InvalidParams", message: `collection: the type ${declared.typeId} of this page has no collection ${collection}. ${insteadOf(collection, Object.keys(declared.collections))}` };
};

/** Why an agent cannot read the history of a document: only a live collection keeps one. */
export const historyless = async (tx: Reader, asking: Asking): Promise<Refusal | undefined> => {
  const { page, principal, params: { collection } } = asking;
  const unknown = await undeclared(tx, asking);
  if (unknown !== undefined || principal.kind !== "agent") return unknown;
  const live = [...(await liveModels(tx, page)).keys()];
  return live.includes(collection)
    ? undefined
    : { error: "InvalidParams", message: `collection: ${collection} is not live, and only a live collection keeps a history. ${live.length === 0 ? "This page has none." : `Live here: ${live.join(", ")}.`} ${NO_HISTORY}` };
};

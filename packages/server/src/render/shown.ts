import type { RenderInput } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import { tabWith } from "../documents/text.js";
import { currentContent, type Page } from "../pages/records.js";
import { type Context, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { RenderJob } from "../ports/renderer.js";

export const NO_PARTS: Refusal = { error: "InvalidParams", message: "This page has no parts. Leave `part` out to see all of it." };

const BOTH: Refusal = { error: "InvalidParams", message: "`part` is a slide and `block` a block of a document: send one of them, not both." };

/** What a render is of: the tab that its block is in, or the part that its view inspects. */
export const shownIn = async (tx: Tx, { deps, params: { part, block }, target: page }: Context<RenderInput, Page>): Promise<Outcome<Partial<RenderJob>>> => {
  if (part !== undefined && block !== undefined) return refuse(BOTH);
  if (part !== undefined) return (await currentContent(tx, page)).kind === "html" ? refuse(NO_PARTS) : ok({ inspect: [part] });
  const tab = block && (await tabWith(tx, { deps, page, block: block.id }));
  return ok(tab === undefined ? {} : { part: tab });
};

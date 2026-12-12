import { fromBase64, type PagesExportParams, RENDER_DEFAULTS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import type { Page } from "../pages/records.js";
import { type Context, ok, type Outcome } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { pictureOf } from "../render/operations.js";

/** A file that was made, with what did not carry. */
interface Made {
  bytes: Uint8Array;
  mimeType: string;
  losses: string[];
}

export type MakeFile = () => Promise<Outcome<Made>>;

export type Asked = Context<PagesExportParams, Page>;

const LOADING = "The page was still loading when it was printed.";

/** Prints a page, at a tab when it is a document that names one. */
export const printed = async (tx: Reader, { context, renderer }: { context: Asked; renderer: Renderer }): Promise<Outcome<MakeFile>> => {
  const { deps, params: { tab }, target: page } = context;
  const known = tab === undefined ? ok(null) : await tabOf(tx, { deps, page, tab });
  if (!known.ok) return known;
  const { pageId, url, version } = page.info;
  const job = { ...RENDER_DEFAULTS, pageId, url, version, print: tab === undefined ? {} : { tab } };
  return ok(async () => {
    const picture = await pictureOf(renderer, () => Promise.resolve(job));
    return picture.ok ? ok({ bytes: fromBase64(picture.value.data), mimeType: "application/pdf", losses: picture.value.settled ? [] : [LOADING] }) : picture;
  });
};

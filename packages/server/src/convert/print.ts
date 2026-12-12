import { fromBase64, type PagesDownloadParams, RENDER_DEFAULTS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import type { Page } from "../pages/records.js";
import { type Context, ok, type Outcome } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { pictureOf } from "../render/operations.js";

/** A file that was made, with what did not carry. */
export interface MadeFile {
  bytes: Uint8Array;
  mimeType: string;
  losses: string[];
}

/** Makes a file. One that waits for its turn asks `still`, when the turn comes, whether the caller may have it. */
export type MakeFile = (still: () => Promise<Outcome<unknown>>) => Promise<Outcome<MadeFile>>;

export type Asked = Context<PagesDownloadParams, Page>;

const LOADING = "The page was still loading when it was printed.";

/** Prints a page, at a part when the request names one. */
export const printed = async (tx: Reader, { context, renderer }: { context: Asked; renderer: Renderer }): Promise<Outcome<MakeFile>> => {
  const { deps, params: { part }, target: page } = context;
  const known = part === undefined ? ok(null) : await tabOf(tx, { deps, page, tab: part });
  if (!known.ok) return known;
  const { pageId, url, version } = page.info;
  const job = { ...RENDER_DEFAULTS, pageId, url, version, print: part === undefined ? {} : { part } };
  return ok(async (still) => {
    const picture = await pictureOf(renderer, async () => {
      const allowed = await still();
      return allowed.ok ? ok(job) : allowed;
    });
    return picture.ok ? ok({ bytes: fromBase64(picture.value.data), mimeType: "application/pdf", losses: picture.value.settled ? [] : [LOADING] }) : picture;
  });
};

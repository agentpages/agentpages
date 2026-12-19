import { fromBase64, type PagesDownloadParams, RENDER_DEFAULTS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import { mainOf } from "../live/main.js";
import { currentContent, type Page } from "../pages/records.js";
import { type Context, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Picture, Renderer } from "../ports/renderer.js";
import { absent, pictureOf } from "../render/operations.js";
import { NO_PARTS } from "../render/shown.js";

/** A file that was made, with what did not carry. */
export interface MadeFile {
  bytes: Uint8Array;
  mimeType: string;
  losses: string[];
}

/** A file of a page that can be made, with no lock held. */
export interface FileMaking {
  pageId: string;
  /** Whether a browser makes it. */
  isPrint: boolean;
  make: () => Promise<Outcome<MadeFile>>;
}

export type Asked = Context<PagesDownloadParams, Page>;

const LOADING = "The page was still loading when it was printed.";

const NO_SHEETS: Refusal = { error: "InvalidParams", message: "The page shows no part, so there is no file of it to make." };

/** A part that the Store knows: a tab of a document, or of a page of html, which has none. That of another page is its view's. */
const isKnownHere = async (tx: Reader, page: Page): Promise<boolean> =>
  (await currentContent(tx, page)).kind === "html" || (await mainOf(tx, { page, sought: "document" })).ok;

/** The PDF of a page as it is, or of the sheets that its view laid out. */
const fileOf = ({ data, settled, printout }: Picture, { part, isKnown }: { part?: string; isKnown: boolean }): Outcome<MadeFile> => {
  const file = { bytes: fromBase64(data), mimeType: "application/pdf" };
  if (printout === undefined) return part === undefined || isKnown ? ok({ ...file, losses: settled ? [] : [LOADING] }) : refuse(NO_PARTS);
  if (printout.sheets.length === 0) return refuse(part === undefined ? NO_SHEETS : absent(part, printout));
  return ok({ ...file, losses: printout.losses });
};

/** Prints a page, at a part when the request names one. */
export const printed = async (tx: Reader, { context, renderer }: { context: Asked; renderer: Renderer }): Promise<Outcome<FileMaking>> => {
  const { deps, params: { part }, target: page } = context;
  const isKnown = await isKnownHere(tx, page);
  const known = part === undefined || !isKnown ? ok(null) : await tabOf(tx, { deps, page, tab: part });
  if (!known.ok) return known;
  const { pageId, url, version } = page.info;
  const job = { ...RENDER_DEFAULTS, pageId, url, version, print: isKnown ? ("page" as const) : ("view" as const), ...(part !== undefined && { part }) };
  const make = async (): Promise<Outcome<MadeFile>> => {
    const picture = await pictureOf(renderer, job);
    return picture.ok ? fileOf(picture.value, { ...(part !== undefined && { part }), isKnown }) : picture;
  };
  return ok({ pageId, isPrint: true, make });
};

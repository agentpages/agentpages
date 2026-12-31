import { fromBase64, type PagesDownloadParams, RENDER_DEFAULTS } from "@agentpages/protocol";
import type { Reader } from "@agentpages/storage";
import { tabOf } from "../documents/text.js";
import { mainOf } from "../live/main.js";
import { currentContent, type Page } from "../pages/records.js";
import { type Context, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Picture, Renderer, SheetsFile } from "../ports/renderer.js";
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

export const NO_SHEETS: Refusal = { error: "InvalidParams", message: "The page shows no part, so there is no file of it to make." };

const NO_PICTURES: Refusal = { error: "InvalidParams", message: "format: png is a file of the sheets that a view lays out, and this page has none. Ask for pdf." };

const MIME_TYPES: Record<SheetsFile["as"], string> = { pdf: "application/pdf", png: "application/zip" };

/** A part that the Store knows: a tab of a document, or of a page of html, which has none. That of another page is its view's. */
const isKnownHere = async (tx: Reader, page: Page): Promise<boolean> =>
  (await currentContent(tx, page)).kind === "html" || (await mainOf(tx, { page, sought: "document" })).ok;

interface Printing {
  part?: string;
  isKnown: boolean;
  as: SheetsFile["as"];
}

/** Why a page that its view did not lay out has no such file, if it has none. */
const unprinted = ({ part, isKnown, as }: Printing): Refusal | undefined => {
  if (as === "png") return NO_PICTURES;
  return part === undefined || isKnown ? undefined : NO_PARTS;
};

/** The PDF of a page as it is, or the file of the sheets that its view laid out. */
const fileOf = ({ data, settled, printout }: Picture, printing: Printing): Outcome<MadeFile> => {
  const { part, as } = printing;
  const file = { bytes: fromBase64(data), mimeType: MIME_TYPES[as] };
  const refusal = printout === undefined ? unprinted(printing) : undefined;
  if (refusal !== undefined) return refuse(refusal);
  if (printout === undefined) return ok({ ...file, losses: settled ? [] : [LOADING] });
  if (printout.sheets.length === 0) return refuse(part === undefined ? NO_SHEETS : absent(part, printout));
  return ok({ ...file, losses: printout.losses });
};

/** What a request asks the renderer for: a PDF or a ZIP of pictures, of the page as it is when the Store knows it. */
const sheetsOf = ({ format, notes }: PagesDownloadParams): SheetsFile => (format === "png" ? { as: "png" } : { as: "pdf", ...(notes && { notes }) });

/** Whether the Store prints the page as it is, once it knows the part asked for. A page that it prints so has no pictures. */
const knownOf = async (tx: Reader, { deps, params: { part, format }, target: page }: Asked): Promise<Outcome<boolean>> => {
  const isKnown = await isKnownHere(tx, page);
  if (isKnown && format === "png") return refuse(NO_PICTURES);
  const known = part === undefined || !isKnown ? ok(null) : await tabOf(tx, { deps, page, tab: part });
  return known.ok ? ok(isKnown) : known;
};

/** Prints a page, or pictures it, at a part when the request names one. */
export const printed = async (tx: Reader, { context, renderer }: { context: Asked; renderer: Renderer }): Promise<Outcome<FileMaking>> => {
  const { params, target: page } = context;
  const { part } = params;
  const known = await knownOf(tx, context);
  if (!known.ok) return known;
  const isKnown = known.value;
  const { pageId, url, version } = page.info;
  const sheets = sheetsOf(params);
  const job = { ...RENDER_DEFAULTS, pageId, url, version, print: isKnown ? ("page" as const) : sheets, ...(part !== undefined && { part }) };
  const make = async (): Promise<Outcome<MadeFile>> => {
    const picture = await pictureOf(renderer, job);
    return picture.ok ? fileOf(picture.value, { ...(part !== undefined && { part }), isKnown, as: sheets.as }) : picture;
  };
  return ok({ pageId, isPrint: true, make });
};

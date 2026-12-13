import { fromBase64, type PageInfo, type Printout, RENDER_DEFAULTS, type ViewPrintParams } from "@agentpages/protocol";
import { ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { absent, NO_PARTS, pictureOf } from "../render/picture.js";

/** A file that was made, with what did not carry. */
export interface MadeFile {
  bytes: Uint8Array;
  mimeType: string;
  /** What the file does not show, each in words for a person. */
  losses: string[];
}

/** A page whose reader may have a file of it, and the file that is asked for. */
export interface Printing {
  page: Pick<PageInfo, "pageId" | "url" | "version">;
  print: ViewPrintParams;
}

const NO_SHEETS: Refusal = { error: "InvalidParams", message: "The page shows no part, so there is no file of it to make." };

const typeOf = ({ as, part }: ViewPrintParams): string => {
  if (as === "pdf") return "application/pdf";
  return part === undefined ? "application/zip" : "image/png";
};

const problemOf = ({ part }: ViewPrintParams, printout: Printout | undefined): Refusal | undefined => {
  if (printout === undefined) return NO_PARTS;
  if (printout.sheets.length > 0) return undefined;
  return part === undefined ? NO_SHEETS : absent(part, printout);
};

/**
 * A file of a page, as a browser shows it now: a PDF with one part a page, the PNG of one part, or a ZIP with the PNG of
 * each. It waits for a turn as every render does. Whoever asks must have checked that the person may read the page.
 */
export const printed = async (renderer: Renderer, { page: { pageId, url, version }, print }: Printing): Promise<Outcome<MadeFile>> => {
  const picture = await pictureOf(renderer, () => Promise.resolve({ ...RENDER_DEFAULTS, pageId, url, version, parts: [], print }));
  if (!picture.ok) return picture;
  const { data, printout } = picture.value;
  const problem = problemOf(print, printout);
  return problem === undefined ? ok({ bytes: fromBase64(data), mimeType: typeOf(print), losses: printout?.losses ?? [] }) : refuse(problem);
};

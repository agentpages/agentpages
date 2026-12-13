import type { Inspection, Printout, ViewPrintParams } from "@agentpages/protocol";
import type { Picture } from "@agentpages/server";
import type { Task } from "../messages.js";
import type { Watch } from "./watch.js";

/** A page that is open in a browser. */
export interface OpenPage {
  /** Resolves once the page and its fonts are loaded. */
  loaded(): Promise<unknown>;
  /** Shows these parts of the page in turn. Resolves with what the view says of them, or with nothing when it has no parts. */
  inspect(parts: string[]): Promise<Inspection | undefined>;
  /** Lays the page out for a file. Resolves with nothing when the view lays out no sheets. */
  print(asked: ViewPrintParams): Promise<Printout | undefined>;
  /** Shows what is this many pixels down the page. */
  scrollTo(y: number): Promise<unknown>;
  /** The size the page says it has, which may be anything. */
  measure(): Promise<{ width: unknown; height: unknown }>;
  /** A PNG of what the browser shows, as base64. */
  capture(): Promise<string>;
  /** The file of the sheets that were laid out, as base64. */
  file(printout: Printout): Promise<string>;
}

interface Settled extends Pick<Picture, "inspection" | "printout"> {
  settled: boolean;
}

/** A view answers once it has drawn all of its parts, so there is nothing else to wait for. */
const inspected = async (page: OpenPage, parts: string[]): Promise<Settled> => {
  await page.loaded();
  const inspection = await page.inspect(parts);
  return { settled: true, ...(inspection && { inspection }) };
};

const laidOut = async (page: OpenPage, print: ViewPrintParams): Promise<Settled> => {
  await page.loaded();
  const printout = await page.print(print);
  return { settled: true, ...(printout && { printout }) };
};

const settled = async (page: OpenPage, { quiet, y }: Pick<Watch, "quiet"> & Pick<Task, "y">): Promise<Settled> => {
  await quiet();
  await page.loaded();
  await page.scrollTo(y);
  await quiet();
  return { settled: true };
};

const late = (ms: number): Promise<Settled> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms, { settled: false });
  });

const countOf = (value: unknown): number => (Number.isSafeInteger(value) ? Math.max(Number(value), 0) : 0);

interface Taking extends Pick<Task, "y" | "parts" | "print" | "settleTimeoutMs"> {
  watch: Watch;
}

const shown = (page: OpenPage, { watch: { quiet }, y, parts, print }: Taking): Promise<Settled> => {
  if (print !== undefined) return laidOut(page, print);
  return parts.length > 0 ? inspected(page, parts) : settled(page, { quiet, y });
};

/**
 * Takes a picture of a page, or makes a file of it, once it has settled, or when it has not settled in time. There is none
 * of parts that the view did not show in time.
 */
export const takePicture = async (page: OpenPage, taking: Taking): Promise<Picture | undefined> => {
  const { watch, y, parts, print, settleTimeoutMs } = taking;
  const outcome = await Promise.race([shown(page, taking), late(settleTimeoutMs)]);
  if ((print !== undefined || parts.length > 0) && !outcome.settled) return undefined;
  await page.scrollTo(y);
  const { printout } = outcome;
  const data = printout !== undefined && printout.sheets.length > 0 ? await page.file(printout) : await page.capture();
  const { width, height } = await page.measure();
  return { data, ...outcome, page: { width: countOf(width), height: countOf(height) }, ...watch.collected() };
};

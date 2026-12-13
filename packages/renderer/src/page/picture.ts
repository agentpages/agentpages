import type { Inspection } from "@agentpages/protocol";
import type { Picture } from "@agentpages/server";
import type { Task } from "../messages.js";
import type { Watch } from "./watch.js";

/** A page that is open in a browser. */
export interface OpenPage {
  /** Resolves once the page and its fonts are loaded. */
  loaded(): Promise<unknown>;
  /** Shows these parts of the page in turn. Resolves with what the view says of them, or with nothing when it has no parts. */
  inspect(parts: string[]): Promise<Inspection | undefined>;
  /** Shows what is this many pixels down the page. */
  scrollTo(y: number): Promise<unknown>;
  /** The size the page says it has, which may be anything. */
  measure(): Promise<{ width: unknown; height: unknown }>;
  /** A PNG of what the browser shows, as base64. */
  capture(): Promise<string>;
}

interface Settled extends Pick<Picture, "inspection"> {
  settled: boolean;
}

/** A view answers once it has drawn all of its parts, so there is nothing else to wait for. */
const inspected = async (page: OpenPage, parts: string[]): Promise<Settled> => {
  await page.loaded();
  const inspection = await page.inspect(parts);
  return { settled: true, ...(inspection && { inspection }) };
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

interface Taking extends Pick<Task, "y" | "parts" | "settleTimeoutMs"> {
  watch: Watch;
}

/**
 * Takes a picture of a page once it has settled, or when it has not settled in time. There is none of parts that the view
 * did not show in time.
 */
export const takePicture = async (page: OpenPage, { watch, y, parts, settleTimeoutMs }: Taking): Promise<Picture | undefined> => {
  const outcome = await Promise.race([parts.length > 0 ? inspected(page, parts) : settled(page, { quiet: watch.quiet, y }), late(settleTimeoutMs)]);
  if (parts.length > 0 && !outcome.settled) return undefined;
  await page.scrollTo(y);
  const png = await page.capture();
  const { width, height } = await page.measure();
  return { png, ...outcome, page: { width: countOf(width), height: countOf(height) }, ...watch.collected() };
};

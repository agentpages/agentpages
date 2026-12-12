import type { Picture } from "@agentpages/server";
import type { Task } from "../messages.js";
import type { Watch } from "./watch.js";

/** A page that is open in a browser. */
export interface OpenPage {
  /** Resolves once the page and its fonts are loaded. */
  loaded(): Promise<unknown>;
  /** Shows what is this many pixels down the page. */
  scrollTo(y: number): Promise<unknown>;
  /** The size the page says it has, which may be anything. */
  measure(): Promise<{ width: unknown; height: unknown }>;
  /** A PNG of what the browser shows, or a PDF of the page, as base64. */
  capture(): Promise<string>;
}

const settled = async (page: OpenPage, { quiet, y }: Pick<Watch, "quiet"> & Pick<Task, "y">): Promise<true> => {
  await quiet();
  await page.loaded();
  await page.scrollTo(y);
  await quiet();
  return true;
};

const late = (ms: number): Promise<false> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms, false);
  });

const countOf = (value: unknown): number => (Number.isSafeInteger(value) ? Math.max(Number(value), 0) : 0);

interface Taking extends Pick<Task, "y" | "settleTimeoutMs"> {
  watch: Watch;
}

/** Takes a picture of a page once it has settled, or when it has not settled in time. */
export const takePicture = async (page: OpenPage, { watch, y, settleTimeoutMs }: Taking): Promise<Picture> => {
  const inTime = await Promise.race([settled(page, { quiet: watch.quiet, y }), late(settleTimeoutMs)]);
  await page.scrollTo(y);
  const data = await page.capture();
  const { width, height } = await page.measure();
  return { data, settled: inTime, page: { width: countOf(width), height: countOf(height) }, ...watch.collected() };
};

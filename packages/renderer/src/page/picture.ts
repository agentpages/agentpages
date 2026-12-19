import type { Inspection } from "@agentpages/protocol";
import type { Picture, Rendered } from "@agentpages/server";
import type { Task } from "../messages.js";
import { type Box, type Clip, clipOf } from "./part.js";
import type { Watch } from "./watch.js";

/** A page that is open in a browser. */
export interface OpenPage {
  /** Resolves once the page and its fonts are loaded. */
  loaded(): Promise<unknown>;
  /** Shows these parts of the page in turn. Resolves with what the view says of them, or with nothing when it has no parts. */
  inspect(parts: string[]): Promise<Inspection | undefined>;
  /** Shows what is this many pixels down the page. */
  scrollTo(y: number): Promise<unknown>;
  /** Shows all of a block, in a window that is made higher when it has to be, and says where it is. Nothing when there is none. */
  showBlock(id: string): Promise<Box | null>;
  /** The size the page says it has, which may be anything. */
  measure(): Promise<{ width: unknown; height: unknown }>;
  /** A PNG of what the browser shows or of a part of it, or a PDF of the page. */
  capture(clip?: Clip): Promise<Pick<Picture, "data" | "size">>;
}

type Place = Pick<Task, "y" | "block">;

/** Shows what the picture is of, and says where it is when it is a block. */
const arrive = async (page: OpenPage, { y, block }: Place): Promise<Box | null> => {
  if (block !== undefined) return page.showBlock(block.id);
  await page.scrollTo(y);
  return null;
};

interface Settled extends Pick<Picture, "inspection"> {
  settled: boolean;
}

/** A view answers once it has drawn all of its parts, so there is nothing else to wait for. */
const inspected = async (page: OpenPage, parts: string[]): Promise<Settled> => {
  await page.loaded();
  const inspection = await page.inspect(parts);
  return { settled: true, ...(inspection && { inspection }) };
};

const settled = async (page: OpenPage, { quiet, ...place }: Pick<Watch, "quiet"> & Place): Promise<Settled> => {
  await quiet();
  await page.loaded();
  await arrive(page, place);
  await quiet();
  return { settled: true };
};

const late = (ms: number): Promise<Settled> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms, { settled: false });
  });

const countOf = (value: unknown): number => (Number.isSafeInteger(value) ? Math.max(Number(value), 0) : 0);

interface Taking extends Omit<Task, "address" | "theme"> {
  watch: Watch;
}

type Taken = Extract<Rendered, { kind: "picture" | "no-block" }>;

const take = async (page: OpenPage, { viewport, y, block }: Pick<Taking, "viewport" | "y" | "block">): Promise<Pick<Picture, "data" | "size"> | null> => {
  if (block === undefined) {
    await page.scrollTo(y);
    return page.capture();
  }
  const box = await page.showBlock(block.id);
  return box === null ? null : page.capture(clipOf(box, { crop: block.crop, window: viewport }));
};

/**
 * Takes a picture of a page, or of a block of it, once it has settled, or when it has not settled in time. There is none
 * when the view did not show the parts to inspect in time.
 */
export const takePicture = async (page: OpenPage, { watch, settleTimeoutMs, viewport, inspect, ...place }: Taking): Promise<Taken | undefined> => {
  const outcome = await Promise.race([inspect === undefined ? settled(page, { quiet: watch.quiet, ...place }) : inspected(page, inspect), late(settleTimeoutMs)]);
  if (inspect !== undefined && !outcome.settled) return undefined;
  const taken = await take(page, { viewport, ...place });
  if (taken === null) return { kind: "no-block" };
  const { width, height } = await page.measure();
  return { kind: "picture", picture: { ...taken, ...outcome, page: { width: countOf(width), height: countOf(height) }, ...watch.collected() } };
};

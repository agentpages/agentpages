import { MAX_INSPECTED, type PageInfo, type PartReport, RENDER_DEFAULTS } from "@agentpages/protocol";
import { type Refusal, refuse } from "../pipeline/index.js";
import { pictureOf, type Rendering } from "./operations.js";

/** What looks wrong on some parts of a page as a commit left them, or why nobody could look. A part without a report is gone, or was past the first 100. */
export type LayoutReport = { seq: number; reports: PartReport[] } | { message: string };

interface LayoutAsked {
  page: Pick<PageInfo, "pageId" | "url" | "version">;
  /** The ids of the parts, such as the slides that an edit changed. */
  parts: readonly string[];
}

/** The longest that an answer waits for its report. */
const PATIENCE_MS = 5000;

const unavailable = (why: string): LayoutReport => ({ message: `The layout was not checked: ${why}` });

const NO_BROWSER = unavailable("this Store has no browser.");

const LATE = unavailable("the browser is busy. Call pages_render with `part` to see it.");

const FAILED = unavailable("the browser failed. Call pages_render with `part` to see it.");

const GONE: Refusal = { error: "Unavailable", message: "Nobody waits for the report any more." };

const looked = async ({ renderer, queue }: Rendering, { asked: { page, parts }, isLate }: { asked: LayoutAsked; isLate: () => boolean }): Promise<LayoutReport> => {
  const { pageId, url, version } = page;
  const job = { ...RENDER_DEFAULTS, pageId, url, version, inspect: parts.slice(0, MAX_INSPECTED) };
  const taken = await queue.take(() => (isLate() ? Promise.resolve(refuse(GONE)) : pictureOf(renderer, job)));
  if (!taken.ok) return taken.refusal.error === "RateLimited" ? LATE : FAILED;
  const { inspection } = taken.value;
  return inspection === undefined ? FAILED : { seq: inspection.seq, reports: inspection.reports };
};

const waited = (ms: number): { late: Promise<LayoutReport>; isLate: () => boolean; stop: () => void } => {
  const over = new AbortController();
  const timer = setTimeout(() => {
    over.abort();
  }, ms);
  const late = new Promise<LayoutReport>((resolve) => {
    over.signal.addEventListener("abort", () => {
      resolve(LATE);
    });
  });
  return { late, isLate: () => over.signal.aborted, stop: () => { clearTimeout(timer); } };
};

/**
 * What looks wrong on some parts of a page, as its view draws them now: at least as new as the last commit before the
 * call. It never rejects, and resolves within 5 seconds. Call it once the transaction of a request is over.
 */
export const layoutOf = async (rendering: Rendering | undefined, asked: LayoutAsked): Promise<LayoutReport> => {
  if (rendering === undefined) return NO_BROWSER;
  const { late, isLate, stop } = waited(PATIENCE_MS);
  const report = await Promise.race([looked(rendering, { asked, isLate }), late]);
  stop();
  return report;
};

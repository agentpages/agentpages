import { MAX_INSPECTED, type PageInfo, type PartReport, RENDER_DEFAULTS } from "@agentpages/protocol";
import type { Rendered, Renderer } from "../ports/renderer.js";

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

const looked = async (renderer: Renderer, { asked: { page, parts }, isLate }: { asked: LayoutAsked; isLate: () => boolean }): Promise<LayoutReport> => {
  const rendered = await renderer
    .render(() => {
      if (isLate()) return Promise.reject(new Error("Nobody waits for the report any more."));
      const { pageId, url, version } = page;
      return Promise.resolve({ ...RENDER_DEFAULTS, pageId, url, version, parts: parts.slice(0, MAX_INSPECTED) });
    })
    .catch((): Rendered => ({ kind: "overrun" }));
  if (rendered.kind === "busy") return LATE;
  if (rendered.kind === "overrun" || rendered.picture.inspection === undefined) return FAILED;
  const { seq, reports } = rendered.picture.inspection;
  return { seq, reports };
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
export const layoutOf = async (renderer: Renderer | undefined, asked: LayoutAsked): Promise<LayoutReport> => {
  if (renderer === undefined) return NO_BROWSER;
  const { late, isLate, stop } = waited(PATIENCE_MS);
  const report = await Promise.race([looked(renderer, { asked, isLate }), late]);
  stop();
  return report;
};

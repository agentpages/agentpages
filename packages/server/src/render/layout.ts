import { MAX_INSPECTED, type PageInfo, type PartReport, RENDER_DEFAULTS } from "@agentpages/protocol";
import type { Renderer } from "../ports/renderer.js";

/** What looks wrong on some parts of a page, or why nobody could look. A part without a report is gone, or was past the first 100. */
export type LayoutReport = { kind: "reports"; reports: PartReport[] } | { kind: "unavailable"; message: string };

interface LayoutAsked {
  page: Pick<PageInfo, "pageId" | "url" | "version">;
  /** The ids of the parts, such as the slides that an edit changed. */
  parts: readonly string[];
}

/** The longest that an answer waits for its report. */
const PATIENCE_MS = 5000;

const unavailable = (why: string): LayoutReport => ({ kind: "unavailable", message: `The layout was not checked: ${why}` });

const NO_BROWSER = unavailable("this Store has no browser.");

const LATE = unavailable("the browser is busy. Call pages_render with `part` to see it.");

const FAILED = unavailable("the browser failed. Call pages_render with `part` to see it.");

const looked = async (renderer: Renderer, { asked: { page, parts }, isLate }: { asked: LayoutAsked; isLate: () => boolean }): Promise<LayoutReport> => {
  const rendered = await renderer.render(() => {
    if (isLate()) return Promise.reject(new Error("Nobody waits for the report any more."));
    const { pageId, url, version } = page;
    return Promise.resolve({ ...RENDER_DEFAULTS, pageId, url, version, parts: parts.slice(0, MAX_INSPECTED) });
  });
  if (rendered.kind === "busy") return LATE;
  const inspection = rendered.kind === "picture" ? rendered.picture.inspection : undefined;
  return inspection === undefined ? FAILED : { kind: "reports", reports: inspection.reports };
};

const waited = (ms: number): { late: Promise<LayoutReport>; isLate: () => boolean; stop: () => void } => {
  const state = { isLate: false, stop: (): void => {} };
  const late = new Promise<LayoutReport>((resolve) => {
    const timer = setTimeout(() => {
      state.isLate = true;
      resolve(LATE);
    }, ms);
    state.stop = () => {
      clearTimeout(timer);
    };
  });
  return { late, isLate: () => state.isLate, stop: state.stop };
};

/**
 * What looks wrong on some parts of a page, as its view draws them now: at least as new as the last commit before the
 * call. It never rejects, and resolves within 5 seconds. Call it once the transaction of a request is over.
 */
export const layoutOf = async (renderer: Renderer | undefined, asked: LayoutAsked): Promise<LayoutReport> => {
  if (renderer === undefined) return NO_BROWSER;
  if (asked.parts.length === 0) return { kind: "reports", reports: [] };
  const { late, isLate, stop } = waited(PATIENCE_MS);
  const report = await Promise.race([looked(renderer, { asked, isLate }).catch(() => FAILED), late]);
  stop();
  return report;
};

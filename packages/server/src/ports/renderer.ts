import type { Diagnostic, LayoutFinding, Inspection, RenderInput, RenderLimits } from "@agentpages/protocol";

/** What to take a picture of, and how. */
export interface RenderJob extends Required<Omit<RenderInput, "part">> {
  /** The parts of the page to look at. The picture is of the last one that is there. With none it is of the page as it opens. */
  parts: string[];
  /** The page's current `url`. */
  url: string;
  /** The page's current version. */
  version: number;
}

/** What went wrong in a page, whatever it looks like. */
export type PageProblem = Exclude<Diagnostic, LayoutFinding>;

export interface Picture {
  /** The PNG, as base64. */
  png: string;
  settled: boolean;
  /** The size of the whole page. */
  page: { width: number; height: number };
  diagnostics: PageProblem[];
  diagnosticsTruncated: boolean;
  /** What the view says of the parts of the job. Absent when the job has none, or the view knows of none. */
  inspection?: Inspection;
}

/** A picture, or why there is none: too many renders wait, or the page kept the browser from taking it, or the view from showing a part, in time. */
export type Rendered = { kind: "picture"; picture: Picture } | { kind: "busy"; retryAfterMs: number } | { kind: "overrun" };

export interface Renderer {
  readonly limits: RenderLimits;
  /**
   * Opens a page in a browser as a viewer who may only read it. It calls `begin` once, when the turn of the render has
   * come. A rejection means that `begin` rejected or that the browser failed.
   */
  render(begin: () => Promise<RenderJob>): Promise<Rendered>;
}

import type { Diagnostic, LayoutFinding, Inspection, Printout, RenderInput, RenderLimits, ViewPrintParams } from "@agentpages/protocol";

/** What to take a picture of, or to make a file of, and how. */
export interface RenderJob extends Required<Omit<RenderInput, "part">> {
  /** The parts of the page to look at. The picture is of the last one that is there. With none it is of the page as it opens. */
  parts: string[];
  /** The page's current `url`. */
  url: string;
  /** The page's current version. */
  version: number;
  /** A file of the sheets that the view lays out, in place of the picture: a PDF, the PNG of a part, or a ZIP of the PNG of each. */
  print?: ViewPrintParams;
}

/** What went wrong in a page, whatever it looks like. */
export type PageProblem = Exclude<Diagnostic, LayoutFinding>;

export interface Picture {
  /** The PNG, or the file, as base64. */
  data: string;
  settled: boolean;
  /** The size of the whole page. */
  page: { width: number; height: number };
  diagnostics: PageProblem[];
  diagnosticsTruncated: boolean;
  /** What the view says of the parts of the job. Absent when the job has none, or the view knows of none. */
  inspection?: Inspection;
  /** What the file has. Absent when the job asks for none, or the view lays out no sheets. */
  printout?: Printout;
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

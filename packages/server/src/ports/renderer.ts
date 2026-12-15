import type { Diagnostic, RenderInput, RenderLimits } from "@agentpages/protocol";

/** What to take a picture of, or to print, and how. */
export interface RenderJob extends Required<RenderInput> {
  /** The page's current `url`. */
  url: string;
  /** The page's current version. */
  version: number;
  /** A PDF of the whole page in place of the picture, or of the part that the fragment of its address names. */
  print?: { part?: string };
}

export interface Picture {
  /** The PNG, or the PDF, as base64. */
  data: string;
  settled: boolean;
  /** The size of the whole page. */
  page: { width: number; height: number };
  diagnostics: Diagnostic[];
  diagnosticsTruncated: boolean;
}

/** A picture, or that the page kept the browser from taking it in time. */
export type Rendered = { kind: "picture"; picture: Picture } | { kind: "overrun" };

export interface Renderer {
  readonly limits: RenderLimits;
  /**
   * Opens a page in a browser as a viewer who may only read it. A Store asks for one render at a time. A rejection
   * means that the browser failed.
   */
  render(job: RenderJob): Promise<Rendered>;
}

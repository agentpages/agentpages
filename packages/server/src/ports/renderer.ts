import type { Diagnostic, RenderInput, RenderLimits, RenderBlock } from "@agentpages/protocol";

/** What to take a picture of, or to print, and how. */
export interface RenderJob extends Required<Omit<RenderInput, "block">> {
  /** The block to show alone. Without one, the render shows what a window shows. */
  block?: RenderBlock;
  /** The page's current `url`. */
  url: string;
  /** The page's current version. */
  version: number;
  /** The part of the page to open, which the fragment of its address names. */
  part?: string;
  /** A PDF of the whole page in place of the picture. */
  print?: true;
}

export interface Picture {
  /** The PNG, or the PDF, as base64. */
  data: string;
  /** The size of the PNG, or of the window that the PDF was printed from. */
  size: { width: number; height: number };
  settled: boolean;
  /** The size of the whole page. */
  page: { width: number; height: number };
  diagnostics: Diagnostic[];
  diagnosticsTruncated: boolean;
}

/** A picture, or why there is none: the page shows no block of that id, or it kept the browser from taking it in time. */
export type Rendered = { kind: "picture"; picture: Picture } | { kind: "no-block" } | { kind: "overrun" };

export interface Renderer {
  readonly limits: RenderLimits;
  /**
   * Opens a page in a browser as a viewer who may only read it. A Store asks for one render at a time. A rejection
   * means that the browser failed.
   */
  render(job: RenderJob): Promise<Rendered>;
}

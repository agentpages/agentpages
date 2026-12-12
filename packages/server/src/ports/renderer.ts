import type { Diagnostic, RenderInput, RenderLimits, RenderPart } from "@agentpages/protocol";

/** What to take a picture of, and how. */
export interface RenderJob extends Required<Omit<RenderInput, "part">> {
  /** The block to show alone. Without one, the render shows what a window shows. */
  part?: RenderPart;
  /** The page's current `url`. */
  url: string;
  /** The page's current version. */
  version: number;
}

export interface Picture {
  /** The PNG, as base64. */
  png: string;
  /** The size of the PNG. */
  size: { width: number; height: number };
  settled: boolean;
  /** The size of the whole page. */
  page: { width: number; height: number };
  diagnostics: Diagnostic[];
  diagnosticsTruncated: boolean;
}

/** A picture, or why there is none: the page shows no block of that id, too many renders wait, or the page kept the browser from taking it in time. */
export type Rendered = { kind: "picture"; picture: Picture } | { kind: "no-block" } | { kind: "busy"; retryAfterMs: number } | { kind: "overrun" };

export interface Renderer {
  readonly limits: RenderLimits;
  /**
   * Opens a page in a browser as a viewer who may only read it. It calls `begin` once, when the turn of the render has
   * come. A rejection means that `begin` rejected or that the browser failed.
   */
  render(begin: () => Promise<RenderJob>): Promise<Rendered>;
}

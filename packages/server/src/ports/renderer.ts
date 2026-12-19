import type { Diagnostic, Inspection, LayoutFinding, Printout, RenderInput, RenderLimits, RenderBlock } from "@agentpages/protocol";

/** What to take a picture of, or to print, and how. */
export interface RenderJob extends Required<Omit<RenderInput, "block" | "part">> {
  /** The block to show alone. Without one, the render shows what a window shows. */
  block?: RenderBlock;
  /** The parts of the page for its view to inspect (section 4.5). The picture is of the last one that is there. */
  inspect?: string[];
  /** The page's current `url`. */
  url: string;
  /** The page's current version. */
  version: number;
  /** The part of the page to open, which the fragment of its address names. */
  part?: string;
  /** A file in place of the picture: a PDF of the page as it is, or a file of the sheets that its view lays out (section 4.5). */
  print?: "page" | SheetsFile;
  /** A format of the page's type that its view makes, in place of the picture (VIEW-6). */
  export?: string;
}

/** A file of the sheets that a view lays out: a PDF, with notes or without, or a ZIP of a PNG of each. */
export type SheetsFile = { as: "pdf"; notes?: true } | { as: "png" };

/** What went wrong in a page, whatever it looks like. */
export type PageProblem = Exclude<Diagnostic, LayoutFinding>;

export interface Picture {
  /** The PNG, or the file, as base64. */
  data: string;
  /** The size of the PNG, or of the window that the PDF was printed from. */
  size: { width: number; height: number };
  settled: boolean;
  /** The size of the whole page. */
  page: { width: number; height: number };
  diagnostics: PageProblem[];
  diagnosticsTruncated: boolean;
  /** What the view says of the parts of the job. Absent when the job has none, or the view knows of none. */
  inspection?: Inspection;
  /** What the file has. Absent when the job asks for none, or the view lays out no sheets. */
  printout?: Printout;
  /** What the file that the view made does not carry. Present exactly when the job asks for an export and the view made it. */
  losses?: string[];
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

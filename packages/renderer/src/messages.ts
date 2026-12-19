import type { ViewExportParams, ViewPrintParams } from "@agentpages/protocol";
import type { RenderJob, Rendered } from "@agentpages/server";

/** What a process is asked to take a picture of. */
export interface Task extends Pick<RenderJob, "viewport" | "theme" | "y" | "block" | "inspect"> {
  /** The URL of a document whose only frame is the page. */
  address: string;
  settleTimeoutMs: number;
  /** To print the page as a PDF, in place of taking a picture: as it is, or as its view lays it out first. */
  print?: true | ViewPrintParams;
  /** To have the view make a file of the page, in place of taking a picture. */
  export?: ViewExportParams;
}

/** What a process says, in this order: its browser runs, the page is opening, and here is its picture, or it has no such block. */
export type Report = { kind: "ready" } | { kind: "opened" } | Extract<Rendered, { kind: "picture" | "no-block" }>;

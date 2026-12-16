import type { Picture, RenderJob } from "@agentpages/server";

/** What a process is asked to take a picture of. */
export interface Task extends Pick<RenderJob, "viewport" | "theme" | "y"> {
  /** The URL of a document whose only frame is the page. */
  address: string;
  settleTimeoutMs: number;
  /** To print the page as a PDF, in place of taking a picture. */
  print?: true;
}

/** What a process says, in this order: its browser runs, the page is opening, and here is its picture. */
export type Report = { kind: "ready" } | { kind: "opened" } | { kind: "picture"; picture: Picture };

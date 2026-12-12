import type { RenderJob, Rendered } from "@agentpages/server";

/** What a process is asked to take a picture of. */
export interface Task extends Pick<RenderJob, "viewport" | "theme" | "y" | "part"> {
  /** The URL of a document whose only frame is the page. */
  address: string;
  settleTimeoutMs: number;
}

/** What a process says, in this order: its browser runs, the page is opening, and here is its picture, or it has no such block. */
export type Report = { kind: "ready" } | { kind: "opened" } | Extract<Rendered, { kind: "picture" | "no-block" }>;

import type { Rendered } from "@agentpages/server";
import type { Task } from "../messages.js";
import { end, ended, type RenderProcess } from "./process.js";

const CAPTURE_MS = 5000;

/** A file takes longer than a picture: it has every slide of a long deck. */
const FILE_MS = 30_000;

/**
 * What a new process renders, once it has ended. A process that ends while the page is open was stopped by the page:
 * the page kept it busy past its deadline, or crashed it. It rejects when the process never opened the page.
 */
export const run = async (child: RenderProcess, task: Task): Promise<Rendered> => {
  const state: { rendered?: Rendered } = {};
  await ended(child, (report, move) => {
    if (report.kind === "ready") child.send(task);
    if (report.kind === "picture" || report.kind === "no-block") state.rendered = report;
    if (report.kind !== "opened") return;
    state.rendered = { kind: "overrun" };
    move(task.settleTimeoutMs + (task.print === undefined ? CAPTURE_MS : FILE_MS));
  });
  if (state.rendered === undefined) throw new Error("The browser failed.");
  return state.rendered;
};

/** Nothing when a browser runs in a new process, which is then ended. Else why none does. */
export const whyNot = async (child: RenderProcess): Promise<string | undefined> => {
  const state: { able?: true } = {};
  await ended(child, () => {
    state.able = true;
    end(child);
  });
  return state.able ? undefined : child.complaint();
};

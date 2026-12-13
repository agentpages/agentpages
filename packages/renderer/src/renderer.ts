import type { Rendered, Renderer, RenderJob } from "@agentpages/server";
import { end, type RenderProcess } from "./process/process.js";
import { run } from "./process/run.js";
import { turnsOf } from "./turns.js";

const MOST_WAITING = 4;

export interface RendererOptions extends Pick<Renderer, "limits"> {
  /** Where the document that frames the page of a job is. It is asked for when the render begins. */
  address: (job: RenderJob) => string;
  /** Starts the process of a render. */
  start: () => RenderProcess;
}

export interface ClosableRenderer extends Renderer {
  /** Ends the render that runs, fails those that wait, and resolves once no process is left. */
  close(): Promise<void>;
}

/** A renderer that runs one render at a time, each in a process and a browser of its own. */
export const createRenderer = ({ limits, address, start }: RendererOptions): ClosableRenderer => {
  const turns = turnsOf(MOST_WAITING);
  const state: { closed?: true; child?: RenderProcess } = {};
  const rendered = async (begin: () => Promise<RenderJob>): Promise<Rendered> => {
    if (state.closed) throw new Error("The renderer is closed.");
    const job = await begin();
    const { viewport, theme, y, parts, print } = job;
    state.child = start();
    const outcome = run(state.child, { address: address(job), settleTimeoutMs: limits.settleTimeoutMs, viewport, theme, y, parts, ...(print && { print }) });
    await outcome.catch(() => {});
    delete state.child;
    return outcome;
  };
  return {
    limits,
    render: (begin) => turns.take(() => rendered(begin)) ?? Promise.resolve({ kind: "busy", retryAfterMs: limits.settleTimeoutMs }),
    close: async () => {
      state.closed = true;
      if (state.child) end(state.child);
      await turns.done();
    },
  };
};

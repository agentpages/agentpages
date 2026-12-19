import type { Renderer, RenderJob } from "@agentpages/server";
import type { Task } from "./messages.js";
import { end, type RenderProcess } from "./process/process.js";
import { run } from "./process/run.js";

export interface RendererOptions extends Pick<Renderer, "limits"> {
  /** Where the document that frames the page of a job is. */
  address: (job: RenderJob) => string;
  /** Starts the process of a render. */
  start: () => RenderProcess;
}

export interface ClosableRenderer extends Renderer {
  /** Ends the render that runs, fails every later one, and resolves once no process is left. */
  close(): Promise<void>;
}

/** The render that runs. */
interface Running {
  child: RenderProcess;
  /** Resolves once its process has ended. */
  over: Promise<unknown>;
}

/** What a process prints: the page as it is, or as its view lays out the part of the job, or all of it. */
const printOf = ({ print, part }: RenderJob): NonNullable<Task["print"]> => (print === "page" || print === undefined ? true : { ...print, ...(part !== undefined && { part }) });

/** What a process is asked of the page beside its picture: to inspect parts, to print it, or to have its view make a file. */
const askedOf = (job: RenderJob): Pick<Task, "inspect" | "print" | "export"> => {
  const { inspect, print, part, export: format } = job;
  return {
    ...(inspect && { inspect }),
    ...(print !== undefined && { print: printOf(job) }),
    ...(format !== undefined && { export: { format, ...(part !== undefined && { part }) } }),
  };
};

/** A renderer that gives each render a process and a browser of its own. */
export const createRenderer = ({ limits, address, start }: RendererOptions): ClosableRenderer => {
  const state: { closed?: true; running?: Running } = {};
  return {
    limits,
    render: async (job) => {
      if (state.closed) throw new Error("The renderer is closed.");
      const { viewport, theme, y, block } = job;
      const child = start();
      const outcome = run(child, { address: address(job), settleTimeoutMs: limits.settleTimeoutMs, viewport, theme, y, ...(block && { block }), ...askedOf(job) });
      const over = outcome.catch(() => {});
      state.running = { child, over };
      await over;
      delete state.running;
      return outcome;
    },
    close: async () => {
      state.closed = true;
      if (state.running === undefined) return;
      end(state.running.child);
      await state.running.over;
    },
  };
};

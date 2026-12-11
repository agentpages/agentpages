import type { Report, Task } from "../messages.js";

/** The process of one render, as much of a `ChildProcess` as the renderer uses, and what is known of it. */
export interface RenderProcess {
  send(task: Task): unknown;
  kill(signal: "SIGTERM" | "SIGKILL"): unknown;
  on(event: "message", heard: (report: Report) => void): unknown;
  on(event: "exit" | "error", ended: () => void): unknown;
  /** The resident memory of the process and of every process under it, in bytes. */
  memory(): Promise<number>;
  /** The first line it wrote as an error. Empty when it wrote none. */
  complaint(): string;
}

const OPEN_MS = 15_000;
const END_MS = 5000;

/** The most resident memory a process may have, with every process under it. */
const MAX_MEMORY_BYTES = 2_147_483_648;

/** How long it takes from one look at the memory to the next. */
const LOOK_MS = 250;

/** Ends a process that runs: it is asked to, and killed when it does not. */
export const end = (child: RenderProcess): void => {
  const timer = setTimeout(() => {
    child.kill("SIGKILL");
  }, END_MS);
  child.on("exit", () => {
    clearTimeout(timer);
  });
  child.kill("SIGTERM");
};

/** Memory that cannot be measured counts as too much. */
const unknown = (): number => Infinity;

/** Kills a process whose memory grows too large. It stops looking once the process has ended. */
const boundMemory = (child: RenderProcess): (() => void) => {
  const state: { ended: boolean; timer?: NodeJS.Timeout } = { ended: false };
  const look = async (): Promise<void> => {
    const bytes = await child.memory().catch(unknown);
    if (state.ended) return;
    if (bytes > MAX_MEMORY_BYTES) child.kill("SIGKILL");
    else state.timer = setTimeout(next, LOOK_MS);
  };
  const next = (): void => {
    void look();
  };
  next();
  return () => {
    state.ended = true;
    clearTimeout(state.timer);
  };
};

/** Hears what a process says, and may move its deadline to this many milliseconds from now. */
type Hear = (report: Report, move: (ms: number) => void) => void;

/**
 * Resolves once a process has ended. It has 15 seconds, and is ended when it still runs at its deadline. It is killed
 * when its memory grows too large.
 */
export const ended = (child: RenderProcess, hear: Hear): Promise<void> =>
  new Promise((resolve) => {
    const state: { timer?: NodeJS.Timeout } = {};
    const move = (ms: number): void => {
      clearTimeout(state.timer);
      state.timer = setTimeout(end, ms, child);
    };
    const release = boundMemory(child);
    const done = (): void => {
      clearTimeout(state.timer);
      release();
      resolve();
    };
    child.on("message", (report) => {
      hear(report, move);
    });
    child.on("exit", done);
    child.on("error", done);
    move(OPEN_MS);
  });

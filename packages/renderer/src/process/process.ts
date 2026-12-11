import type { Report, Task } from "../messages.js";

/** The process of one render, as much of a `ChildProcess` as the renderer uses. */
export interface RenderProcess {
  send(task: Task): unknown;
  kill(signal: "SIGTERM" | "SIGKILL"): unknown;
  on(event: "message", heard: (report: Report) => void): unknown;
  on(event: "exit" | "error", ended: () => void): unknown;
}

const OPEN_MS = 15_000;
const END_MS = 5000;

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

/** Hears what a process says, and may move its deadline to this many milliseconds from now. */
type Hear = (report: Report, move: (ms: number) => void) => void;

/** Resolves once a process has ended. It has 15 seconds, and is ended when it still runs at its deadline. */
export const ended = (child: RenderProcess, hear: Hear): Promise<void> =>
  new Promise((resolve) => {
    const state: { timer?: NodeJS.Timeout } = {};
    const move = (ms: number): void => {
      clearTimeout(state.timer);
      state.timer = setTimeout(end, ms, child);
    };
    const done = (): void => {
      clearTimeout(state.timer);
      resolve();
    };
    child.on("message", (report) => {
      hear(report, move);
    });
    child.on("exit", done);
    child.on("error", done);
    move(OPEN_MS);
  });

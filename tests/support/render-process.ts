import { type RenderProcess, type Report, type Task, createRenderer, type ClosableRenderer } from "@agentpages/renderer";
import type { RenderJob } from "@agentpages/server";
import { Readable } from "node:stream";
import { vi } from "vitest";
import { PICTURE } from "./renderer.ts";

type Signal = "SIGTERM" | "SIGKILL";

/** A process that a test plays. */
export interface FakeProcess extends RenderProcess {
  /** What it was sent, and the signals it got. */
  got: unknown[];
  say: (report: Report) => void;
  end: (how?: "exit" | "error") => void;
  /** How much memory it has, or why that cannot be told. */
  uses: (memory: number | Error) => void;
}

/** A process that ends on these signals, and that wrote this as an error. */
export const fakeProcess = (heeded: Signal[] = ["SIGTERM", "SIGKILL"], complaint = ""): FakeProcess => {
  const state: { memory: number | Error } = { memory: 0 };
  const events = new Readable();
  const got: unknown[] = [];
  const end = (how: "exit" | "error" = "exit"): void => {
    events.emit(how);
  };
  return {
    got,
    end,
    on: events.on.bind(events),
    say: (report) => {
      events.emit("message", report);
    },
    uses: (memory) => {
      state.memory = typeof memory === "number" && memory <= 2 * 1024 ** 3 ? 0 : memory;
    },
    complaint: () => complaint,
    memory: () => (typeof state.memory === "number" ? Promise.resolve(state.memory) : Promise.reject(state.memory)),
    send: (task: Task) => got.push(task),
    kill: (signal: Signal) => {
      got.push(signal);
      if (heeded.includes(signal)) end();
    },
  };
};

export const LIMITS = { maxWidth: 1568, maxHeight: 1568, settleTimeoutMs: 10_000 };

export const JOB: RenderJob = { pageId: "page", url: "https://pages.test/p/page/secret", version: 3, viewport: { width: 800, height: 600 }, theme: "dark", y: 40 };

export const begin = (): Promise<RenderJob> => Promise.resolve(JOB);

export interface Rendering {
  renderer: ClosableRenderer;
  /** Every process that was started, oldest first. */
  processes: FakeProcess[];
}

export const renderingWith = (heeded?: Signal[]): Rendering => {
  const processes: FakeProcess[] = [];
  const renderer = createRenderer({
    limits: LIMITS,
    address: ({ pageId, version }) => `https://pages.test/render/${pageId}/${version}`,
    start: () => {
      const started = fakeProcess(heeded);
      processes.push(started);
      return started;
    },
  });
  return { renderer, processes };
};

interface Begun {
  rendering: Rendering;
  child: FakeProcess;
  /** What the renderer answers, or why it failed. */
  rendered: Promise<unknown>;
  /** What the process has got this much later. */
  gotAfter: (ms: number) => Promise<unknown[]>;
}

/** A render whose process runs. */
export const begun = async (heeded?: Signal[]): Promise<Begun> => {
  const rendering = renderingWith(heeded);
  const rendered = rendering.renderer.render(begin).catch(String);
  await pass();
  const child = current(rendering);
  const gotAfter = async (ms: number): Promise<unknown[]> => {
    await pass(ms);
    return [...child.got];
  };
  return { rendering, child, rendered, gotAfter };
};

/** The process of the render that runs. */
export const current = ({ processes }: Rendering): FakeProcess => {
  const last = processes.at(-1);
  if (last === undefined) throw new Error("No process was started.");
  return last;
};

/** Lets every promise that can settle do so, and this much time pass. */
export const pass = (ms = 0): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

/** Plays a process that takes its picture. */
export const succeed = (rendering: Rendering): Promise<unknown> => {
  const running = current(rendering);
  running.say({ kind: "ready" });
  running.say({ kind: "opened" });
  running.say({ kind: "picture", picture: PICTURE });
  running.end();
  return pass();
};

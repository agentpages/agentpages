import type { HostEvent } from "@agentpages/host";
import { type Answer, failure, type HostRequest, type PageInfo, type Thread, type ViewThreads } from "@agentpages/protocol";
import { createShell, type DraftTarget, type Framed, type Screen, type Shell, type ShellPorts } from "@agentpages/shell";
import { counter } from "./bridge.ts";
import { CAPABILITY, gate, LINK, settle, SHOWN } from "./host.ts";
import { op, PAGE } from "./store.ts";

export const SRC = "https://page-1.pages.test/frame/a-ticket";

/** The id of the thread `thread` makes. */
export const FIRST: string = op(1);

export const SECOND: string = op(2);

export const page = (changed: Partial<PageInfo> = {}): PageInfo => ({
  pageId: PAGE,
  title: "A plan",
  version: SHOWN,
  access: "link-write",
  url: LINK,
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...changed,
});

export const result = (value: unknown): Answer => ({ kind: "result", result: value });

/** The result of an opening for a signed-in viewer. */
export const openedResult = (changed: Partial<PageInfo> = {}): Record<string, unknown> => ({ page: page(changed), src: SRC, visitor: "viewer", viewerAccess: "write" });

export const opened = (changed: Partial<PageInfo> = {}): Answer => result(openedResult(changed));

export const thread = (changed: Partial<Thread> = {}): Thread => ({
  id: FIRST,
  pageId: PAGE,
  version: SHOWN,
  status: "open",
  seq: 1,
  entries: [{ id: FIRST, author: { id: "v1", name: "Ada" }, body: "Is this right?", createdAt: "2026-01-01T12:00:00.000Z" }],
  ...changed,
});

export const listed = (...threads: Thread[]): Answer => result({ threads, seq: threads.length });

export const rateLimited = (retryAfterMs: number): Answer => ({
  kind: "failure",
  failure: failure({ error: "RateLimited", message: "Too many.", requestId: "store-request", retryAfterMs }),
});

type Scripted = Answer | Promise<Answer>;

/** A frame the shell asked for, and what it did with it. */
export interface FrameSubject {
  framed: Framed;
  on: (event: HostEvent) => void;
  /** `close` and `remove`, in the order the shell called them. */
  calls: string[];
  /** Ends the wait of the shell for the view to close. */
  closed: () => void;
  /** What the view was told of the threads on its words, oldest first. */
  told: ViewThreads[];
}

export interface ShellSubject {
  shell: Shell;
  /** What the shell shows now. */
  screen: () => Screen;
  /** How often it showed something. */
  shows: () => number;
  frames: FrameSubject[];
  opens: { url: string; requestId: string }[];
  /** Every host operation the link was asked, in order. */
  hosts: HostRequest[];
  /** What the fake Store answers. A test replaces each while it runs. */
  store: { open: () => Scripted; list: (request: HostRequest) => Scripted; change: (request: HostRequest) => Scripted };
  /** The waits of the shell that are not over, by their lengths in milliseconds. */
  waits: { ms: number; end: () => void }[];
  clock: { now: number };
  /** Whether the viewer has just clicked, and the links the shell opened. */
  tabs: { clicked: boolean; opened: string[] };
}

const frameOver = (frames: FrameSubject[]): ShellPorts["embed"] => (framed, on) => {
  const closing = gate<void>();
  const [calls, told]: [string[], ViewThreads[]] = [[], []];
  frames.push({ framed, on, calls, told, closed: closing.open });
  return {
    close: () => {
      calls.push("close");
      return closing.promise;
    },
    remove: () => {
      calls.push("remove");
    },
    threads: (threads) => {
      told.push(threads);
    },
  };
};

const linkOver = ({ opens, hosts, store }: Pick<ShellSubject, "opens" | "hosts" | "store">): ShellPorts["link"] => ({
  open: (request) => {
    opens.push(request);
    return Promise.resolve(store.open());
  },
  host: (request) => {
    hosts.push(request);
    return Promise.resolve(request.operation === "comments_list" ? store.list(request) : store.change(request));
  },
  view: () => Promise.resolve(result({})),
});

const waitIn =
  (waits: ShellSubject["waits"]): ShellPorts["wait"] =>
  (ms) => {
    const { promise, open } = gate<void>();
    waits.push({ ms, end: open });
    return promise;
  };

/** A shell over a fake Store and fake frames. */
export const shellSubject = (): ShellSubject => {
  const screens: Screen[] = [];
  const kept: Omit<ShellSubject, "shell"> = {
    screen: () => screens.at(-1) ?? {},
    shows: () => screens.length,
    frames: [],
    opens: [],
    hosts: [],
    waits: [],
    clock: { now: 0 },
    tabs: { clicked: true, opened: [] },
    store: { open: () => opened(), list: () => listed(), change: () => result(thread()) },
  };
  const shell = createShell({
    link: linkOver(kept),
    url: LINK,
    capability: CAPABILITY,
    now: () => kept.clock.now,
    id: counter("id-"),
    wait: waitIn(kept.waits),
    embed: frameOver(kept.frames),
    openLink: (url) => {
      if (kept.tabs.clicked) kept.tabs.opened.push(url);
      return kept.tabs.clicked;
    },
    show: (screen) => {
      screens.push(screen);
    },
  });
  return { ...kept, shell };
};

export interface EnteredShell extends ShellSubject {
  frame: FrameSubject;
}

/** A shell that shows its page. */
export const entered = async (subject: ShellSubject = shellSubject()): Promise<EnteredShell> => {
  subject.shell.open();
  await settle();
  const [frame] = subject.frames;
  if (frame === undefined) throw new Error("The shell shows no frame.");
  return { ...subject, frame };
};

/** The draft of `target` as it is on the screen. */
export const draftIn = ({ page: shown }: Screen, target: DraftTarget): unknown =>
  target === null ? shown?.comments.start : shown?.comments.threads.find((at) => at.thread.id === target)?.reply;

/** The operations that were not a listing, with their inputs. */
export const changes = ({ hosts }: ShellSubject): [string, unknown][] =>
  hosts.filter(({ operation }) => operation !== "comments_list").map(({ operation, input }) => [operation, input]);

/** Writes `text` in the draft of `target` and sends it. */
export const sendDraft = async (subject: ShellSubject, [target, text]: [DraftTarget, string]): Promise<void> => {
  subject.shell.write(target, text);
  subject.shell.send(target);
  await settle();
};

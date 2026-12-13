import { type HostEvent, type Mounted, mount, type Serving } from "@agentpages/host";
import { type Answer, type HostRequest, UUID_PATTERN, type ViewRequest } from "@agentpages/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { locksOf } from "./support/locks.ts";
import { CAPABILITY, gate, heads, LINK, request, settle, SHOWN, VIEW_ID } from "./support/host.ts";

const ORIGIN = "https://page-1.pages.test";

interface Heard {
  source: unknown;
  origin: string;
  data: unknown;
}

type Listener = (event: Heard) => void;

interface Page {
  postMessage: (message: unknown, targetOrigin: string) => void;
}

interface Subject {
  mounted: Mounted;
  /** The window of the page in the frame. */
  page: Page;
  frame: { src: string; contentWindow: Page | null };
  /** Delivers a message to the window of the host, as every listener on it hears it. */
  hear: (event: Heard) => void;
  listeners: Set<Listener>;
  /** Shows the window to the viewer, or hides it. */
  show: (visibilityState: "visible" | "hidden") => void;
  watchers: Set<() => void>;
  posted: [unknown, string][];
  hosts: HostRequest[];
  views: ViewRequest[];
  events: HostEvent[];
}

/** A document that the viewer sees until the test hides it. */
const seen = (): Pick<Subject, "show" | "watchers"> => {
  const watchers: Subject["watchers"] = new Set();
  const shown = {
    visibilityState: "visible",
    addEventListener: (type: string, watcher: () => void) => type === "visibilitychange" && watchers.add(watcher),
    removeEventListener: (type: string, watcher: () => void) => type === "visibilitychange" && watchers.delete(watcher),
  };
  vi.stubGlobal("document", shown);
  const show: Subject["show"] = (visibilityState) => {
    shown.visibilityState = visibilityState;
    watchers.forEach((watcher) => { watcher(); });
  };
  return { watchers, show };
};

const subject = (answer = (): Promise<Answer> => Promise.resolve(heads())): Subject => {
  const sight = seen();
  const listeners = new Set<Listener>();
  const posted: Subject["posted"] = [];
  const hosts: HostRequest[] = [];
  const views: ViewRequest[] = [];
  const events: HostEvent[] = [];
  vi.stubGlobal("window", {
    addEventListener: (type: string, listener: Listener) => type === "message" && listeners.add(listener),
    removeEventListener: (type: string, listener: Listener) => type === "message" && listeners.delete(listener),
  });
  const page: Page = {
    postMessage: (message, targetOrigin) => {
      posted.push([message, targetOrigin]);
    },
  };
  const link: Serving["link"] = {
    host: (asked) => {
      hosts.push(asked);
      return answer();
    },
    view: (asked) => {
      views.push(asked);
      return Promise.resolve({ kind: "result", result: { viewer: null } });
    },
  };
  const frame: Subject["frame"] = { src: `${ORIGIN}/view?page=1`, contentWindow: page };
  const on = (event: HostEvent): void => {
    events.push(event);
  };
  const mounted = mount({ frame, url: LINK, viewId: VIEW_ID, version: SHOWN, capability: CAPABILITY, access: "write", link, on });
  const hear: Subject["hear"] = (event) => {
    listeners.forEach((listener) => {
      listener(event);
    });
  };
  return { mounted, page, frame, hear, listeners, ...sight, posted, hosts, views, events };
};

const IDENTITY = request(1, { method: "agentpages/identity/get" });

beforeEach(() => {
  vi.stubGlobal("navigator", { locks: locksOf() });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("[SEC-2] a mounted host answers its frame, at the origin of the frame only", async () => {
  const { hear, page, posted, views } = subject();
  hear({ source: page, origin: ORIGIN, data: IDENTITY });
  await settle();
  expect(views.map(({ method, url }) => [method, url])).toStrictEqual([["agentpages/identity/get", LINK]]);
  expect(posted).toStrictEqual([[{ jsonrpc: "2.0", id: 1, result: { viewer: null } }, ORIGIN]]);
});

test("[SEC-2] a message from another window or another origin reaches no link and gets no answer", async () => {
  const { hear, page, posted, views } = subject();
  hear({ source: { postMessage: page.postMessage }, origin: ORIGIN, data: IDENTITY });
  hear({ source: page, origin: "https://page-2.pages.test", data: IDENTITY });
  hear({ source: null, origin: "null", data: IDENTITY });
  await settle();
  expect([views, posted]).toStrictEqual([[], []]);
});

test("[REL-25] a mounted host draws a new UUID for every request", async () => {
  const { hear, page, views, hosts } = subject();
  hear({ source: page, origin: ORIGIN, data: IDENTITY });
  hear({ source: page, origin: ORIGIN, data: IDENTITY });
  const ids = [...hosts, ...views].map(({ requestId }) => requestId);
  expect(ids.map((id) => UUID_PATTERN.test(id))).toStrictEqual([true, true, true]);
  expect(new Set(ids).size).toBe(3);
  await settle();
});

test("[HOST-18] a mounted host asks for heads by the timers of its window, again at once only after new ones", async () => {
  const { hosts } = subject();
  await settle();
  vi.advanceTimersByTime(0);
  await settle();
  expect(hosts).toHaveLength(2);
  vi.advanceTimersByTime(999);
  expect(hosts).toHaveLength(2);
  vi.advanceTimersByTime(1);
  expect(hosts).toHaveLength(3);
});

test("[HOST-19] a mounted host asks for heads only while its window is visible", async () => {
  const { hosts, show } = subject();
  await settle();
  show("hidden");
  vi.advanceTimersByTime(5000);
  expect(hosts).toHaveLength(1);
  show("visible");
  expect(hosts).toHaveLength(2);
});

/** A host whose Store holds each request that may wait, until the window is closed. */
const held = async (second: Promise<Answer> = new Promise(() => {})): Promise<Subject> => {
  const asked = { times: 0 };
  const made = subject(() => {
    asked.times += 1;
    return asked.times === 1 ? Promise.resolve(heads()) : second;
  });
  await settle();
  vi.advanceTimersByTime(0);
  await settle();
  return made;
};

const mayWait = ({ hosts }: Subject): boolean => JSON.stringify(hosts.at(-1)?.input).includes("waitMs");

test("[HOST-20] the windows of one browser let the Store hold three requests, and another asks without waiting", async () => {
  const windows = [await held(), await held(), await held(), await held()];
  expect(windows.map(mayWait)).toStrictEqual([true, true, true, false]);
});

test("[HOST-20] a window that has no place takes one as soon as it asks after another gave its place back", async () => {
  const ended = gate<Answer>();
  const first = await held(ended.promise);
  await held();
  await held();
  const last = subject();
  await settle();
  vi.advanceTimersByTime(0);
  await settle();
  const before = mayWait(last);
  await first.mounted.close();
  ended.open(heads());
  await settle();
  vi.advanceTimersByTime(1000);
  await settle();
  expect([before, mayWait(last)]).toStrictEqual([false, true]);
});

test("[REL-17] a mounted host that is closed leaves no listener and no timer behind", async () => {
  const { mounted, listeners, watchers, hosts } = subject();
  await settle();
  expect([listeners.size, watchers.size, vi.getTimerCount()]).toStrictEqual([1, 1, 1]);
  await mounted.close();
  expect([listeners.size, watchers.size, vi.getTimerCount()]).toStrictEqual([0, 0, 0]);
  vi.advanceTimersByTime(5000);
  expect(hosts).toHaveLength(1);
});

test("[SEC-2] a mounted host whose frame lost its window posts nothing", async () => {
  const { hear, page, frame, posted, views } = subject();
  hear({ source: page, origin: ORIGIN, data: IDENTITY });
  frame.contentWindow = null;
  await settle();
  expect(views).toHaveLength(1);
  expect(posted).toStrictEqual([]);
});

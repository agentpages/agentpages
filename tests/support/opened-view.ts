import type { ClientPorts } from "@agentpages/client";
import { serve, type StoreLink } from "@agentpages/host";
import { PROTOCOL_VERSION } from "@agentpages/protocol";
import { onTestFinished, vi } from "vitest";
import { counter, type ManualTimers, manualTimers, portPair } from "./bridge.ts";
import { failed, settle } from "./host.ts";
import { resized } from "./layout.ts";
import { uuid } from "./store.ts";
import { capabilityWith, type StoredPage } from "./stored-page.ts";

/** A view of a page in a real Store, as someone has it who reads the page. */
export interface OpenView {
  element: HTMLElement;
  timers: ManualTimers;
  /** The methods that the Store fails at. A test changes them. */
  refused: Set<string>;
  /** Lets the Store answer what it left waiting. */
  answer: () => void;
  /** What the view asked of the Store, by method. */
  asked: string[];
  /** The links that the view asked the host to open. */
  links: string[];
  /** Lets some time pass, and everything on its way arrive. */
  pass: (ms?: number) => Promise<void>;
}

export interface Viewing {
  /** What the Store fails at from the start. */
  refuses?: string[] | undefined;
  /** What the Store answers only once it is let. */
  leaves?: string[] | undefined;
  /** What the host does not have. */
  lacks?: "files" | undefined;
}

interface ViewToOpen extends Viewing {
  mount: (element: Element, ports: ClientPorts) => Promise<void>;
  models: Iterable<string>;
}

/** How many requests of a view have no answer yet. */
interface Waiting {
  count: number;
}

/** The methods that the Store answers only once it is let. */
interface Late {
  methods: readonly string[];
  answered: Promise<void>;
}

const linkTo = ({ target }: StoredPage, { refused, asked, waiting, late }: Pick<OpenView, "refused" | "asked"> & { waiting: Waiting; late: Late }): StoreLink => {
  const principal = { kind: "viewer", subject: "reader" } as const;
  return {
    host: (request) => target.host({ ...request, principal }),
    view: async (request) => {
      asked.push(request.method);
      if (late.methods.includes(request.method)) await late.answered;
      waiting.count += 1;
      const answer = refused.has(request.method) ? failed("Internal") : await target.view({ ...request, principal });
      waiting.count -= 1;
      return answer;
    },
  };
};

/** Lets messages go back and forth between the view, its host and the Store, until a while after the last answer. */
const settled = async (waiting: Waiting, rounds = 30): Promise<void> => {
  await settle();
  if (waiting.count > 0) await settled(waiting);
  else if (rounds > 0) await settled(waiting, rounds - 1);
};

/** Takes away at the end of the test what a view listens to on the document, as closing its page does. */
const forgetListeners = (): void => {
  const added = vi.spyOn(document, "addEventListener");
  onTestFinished(() => {
    for (const [type, listener] of added.mock.calls) document.removeEventListener(type, listener);
    added.mockRestore();
  });
};

const placed = (): HTMLElement => {
  const element = document.createElement("div");
  document.body.append(element);
  onTestFinished(() => { element.remove(); });
  return element;
};

/** Opens a view of a page and resolves once it shows. */
export const openStoredView = async (stored: StoredPage, { mount, models, refuses, leaves = [], lacks }: ViewToOpen): Promise<OpenView> => {
  forgetListeners();
  const [opIds, waiting, near, far] = [counter(), { count: 0 }, ...portPair()];
  const kept = { refused: new Set(refuses), asked: new Array<string>(), links: new Array<string>(), timers: manualTimers(), element: placed() };
  const late = { methods: leaves, answer: (): void => {}, answered: Promise.resolve() };
  late.answered = new Promise((resolve) => { late.answer = resolve; });
  const ports = { timers: kept.timers, random: () => 0.5 };
  const on: Parameters<typeof serve>[0]["on"] = (event) => {
    if (event.kind === "link") kept.links.push(event.url);
  };
  const { files, ...others } = capabilityWith(models);
  const capability = { version: PROTOCOL_VERSION, ...others, ...(lacks !== "files" && { files }) };
  serve({ url: stored.url, version: 1, capability, access: "read", link: linkTo(stored, { ...kept, waiting, late }), on, intervalMs: 100 }, { ...ports, port: far, id: counter("host-") });
  await mount(kept.element, { ...ports, port: near, clock: { now: () => 0 }, opId: () => uuid(opIds()), report: (error) => { throw error; } });
  await settled(waiting);
  resized();
  const pass = async (ms = 100): Promise<void> => {
    kept.timers.advance(ms);
    await settled(waiting);
  };
  return { ...kept, answer: late.answer, pass };
};

/** The one element that a selector finds. */
export const inside = (element: HTMLElement, selector: string): HTMLElement => {
  const found = element.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`There is no ${selector}.`);
  return found;
};

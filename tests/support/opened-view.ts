import type { ClientPorts } from "@agentpages/client";
import { type Mounted, type Places, serve, type StoreLink } from "@agentpages/host";
import { type Port, PROTOCOL_VERSION } from "@agentpages/protocol";
import { onTestFinished, vi } from "vitest";
import { counter, LOOKING, type ManualTimers, manualTimers, portPair } from "./bridge.ts";
import { failed, settle } from "./host.ts";
import { resized } from "./layout.ts";
import { seeded } from "./random.ts";
import { inTurn, uuid } from "./store.ts";
import { capabilityWith, type StoredPage } from "./stored-page.ts";

type Denial = Parameters<typeof failed>[0];

/** A view of a page in a real Store, as someone has it who may read or change the page. */
export interface OpenView extends Pick<Mounted, "inspect" | "print" | "export"> {
  element: HTMLElement;
  timers: ManualTimers;
  /** The methods that the Store fails at. A test changes them. */
  refused: Set<string>;
  /** Why the Store takes nothing by a method, whenever it is asked. A test changes them. */
  denied: Map<string, Denial>;
  /** Lets the Store answer what it left waiting. */
  answer: () => void;
  /** What the view asked of the Store, by method. */
  asked: string[];
  /** The links that the view asked the host to open. */
  links: string[];
  /** Lets some time pass, as much as the host needs to see a change, and everything on its way arrive. */
  pass: (ms?: number) => Promise<void>;
}

export interface Viewing {
  /** What the Store fails at from the start. */
  refuses?: string[] | undefined;
  /** What the Store answers only once it is let. */
  leaves?: string[] | undefined;
  /** What the host does not have. */
  lacks?: "files" | undefined;
  /** What the person may do to the page. */
  access?: "read" | "write" | undefined;
  /** Each person who has the page open is another number. */
  person?: number | undefined;
}

interface ViewToOpen extends Viewing {
  mount: (element: Element, ports: ClientPorts) => Promise<void>;
  models: Iterable<string>;
}

/** How many requests have no answer yet, of the view and of its host, and how many messages between the two did not arrive yet. */
interface Underway {
  count: number;
}

/** A browser with no place for a request that the Store holds, so that all are answered soon. */
const NO_ROOM: Places = (run) => run(false);

/** The methods that the Store answers only once it is let. */
interface Late {
  methods: readonly string[];
  answered: Promise<void>;
}

/** How long the host waits between two requests for the heads (HOST-18). */
const SPACING_MS = 1000;

/** How many turns of the event loop pass before the Store begins with a request, as on a slow machine. */
const SLOW_TURNS = 60;

/** Asks the Store, which takes its time. */
const asking = async <T>(underway: Underway, ask: () => Promise<T>): Promise<T> => {
  underway.count += 1;
  await inTurn(Array.from({ length: SLOW_TURNS }), settle);
  const answer = await ask();
  underway.count -= 1;
  return answer;
};

const linkTo = ({ target }: StoredPage, { refused, denied, asked, underway, late }: Pick<OpenView, "refused" | "denied" | "asked"> & { underway: Underway; late: Late }): StoreLink => {
  const principal = { kind: "viewer", subject: "reader" } as const;
  return {
    host: (request) => asking(underway, () => target.host({ ...request, principal })),
    view: async (request) => {
      asked.push(request.method);
      if (late.methods.includes(request.method)) await late.answered;
      return asking(underway, () => {
        const denial = denied.get(request.method) ?? (refused.has(request.method) ? "Internal" : undefined);
        return denial === undefined ? target.view({ ...request, principal }) : Promise.resolve(failed(denial));
      });
    },
  };
};

/** One end of a channel, whose messages are underway until the other end has them. */
const counted = (port: Port, underway: Underway): Port => ({
  post: (message) => {
    underway.count += 1;
    port.post(message);
  },
  listen: (receive) =>
    port.listen((message) => {
      receive(message);
      underway.count -= 1;
    }),
});

/** Resolves once nothing is underway: then the view shows all that its host knows, however long that took. */
const settled = async (underway: Underway): Promise<void> => {
  await settle();
  if (underway.count > 0) await settled(underway);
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
export const openStoredView = async (stored: StoredPage, { mount, models, refuses, leaves = [], lacks, access = "read", person = 1 }: ViewToOpen): Promise<OpenView> => {
  forgetListeners();
  const [opIds, underway, [near, far]] = [counter(), { count: 0 }, portPair()];
  const kept = { refused: new Set(refuses), denied: new Map<string, Denial>(), asked: new Array<string>(), links: new Array<string>(), timers: manualTimers(), element: placed() };
  const late = { methods: leaves, answer: (): void => {}, answered: Promise.resolve() };
  late.answered = new Promise((resolve) => { late.answer = resolve; });
  const ports = { timers: kept.timers, random: seeded(person) };
  const on: Parameters<typeof serve>[0]["on"] = (event) => {
    if (event.kind === "link") kept.links.push(event.url);
  };
  const { files, ...others } = capabilityWith(models);
  const capability = { version: PROTOCOL_VERSION, ...others, ...(lacks !== "files" && { files }) };
  const mounted = serve({ url: stored.url, version: 1, viewId: uuid(person), capability, access, link: linkTo(stored, { ...kept, underway, late }), on }, { ...ports, now: kept.timers.now, sight: LOOKING, places: NO_ROOM, port: counted(far, underway), id: counter("host-") });
  await mount(kept.element, { ...ports, port: counted(near, underway), clock: { now: () => 0 }, opId: () => uuid(person * 1000 + opIds()), report: (error) => { throw error; } });
  await settled(underway);
  resized();
  const pass = async (ms = SPACING_MS): Promise<void> => {
    kept.timers.advance(ms);
    await settled(underway);
  };
  return { ...kept, inspect: (parts) => mounted.inspect(parts), print: (asked) => mounted.print(asked), export: (asked) => mounted.export(asked), answer: late.answer, pass };
};

/** The one element that a selector finds. */
export const inside = (element: Element, selector: string): HTMLElement => {
  const found = element.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`There is no ${selector}.`);
  return found;
};

import type { Answer, HostRequest } from "@agentpages/protocol";
import { mountShell } from "@agentpages/shell";
import { expect, onTestFinished, vi } from "vitest";
import { CAPABILITY, heads, settle } from "./host.ts";
import { isObject, type JsonObject } from "./json.ts";
import { locksOf } from "./locks.ts";
import { listed, opened, openedResult, result, SRC, thread } from "./shell.ts";

const PATH = "/p/1/the-secret";

/** The address the viewer is at, without the query and the hash the document has. */
export const ADDRESS = `${location.origin}${PATH}`;

export const FRAME_ORIGIN: string = new URL(SRC).origin;

/** The form that starts a thread. */
export const START = "aside > form";

/** The form that answers the first thread. */
export const REPLY = "aside > ol > li:first-child form";

export const A_UUID: unknown = expect.stringMatching(/^[0-9a-f-]{36}$/u);

type Scripted = Answer | Promise<Answer>;

/** The server behind the shell: what it answers, and what it was asked. */
export interface Server {
  open: Scripted;
  heads: Scripted;
  list: Scripted;
  change: Scripted;
  /** The status of every answer. */
  status: number;
  asked: { address: unknown; body: JsonObject }[];
  /** The `authorization` of every request. */
  authorizations: (string | null)[];
}

const SESSION_KEY = "agentpages.session";

const SESSION = "the-session";

/** The session the browser keeps. */
export const keptSession = (): string | null => localStorage.getItem(SESSION_KEY);

export const keepSession = (session: string): void => {
  localStorage.setItem(SESSION_KEY, session);
};

/** What a browser that blocks storage does when it is used. */
export const refuse = (): never => {
  throw new DOMException("Blocked.", "SecurityError");
};

/** Makes the browser throw at every use of its storage, as one that blocks it does. */
export const blockStorage = (): void => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
};

const answerOf = (server: Server, { operation }: Partial<HostRequest>): Scripted => {
  if (operation === undefined) return server.open;
  if (operation === "pages_heads") return server.heads;
  return operation === "comments_list" ? server.list : server.change;
};

const bodyOf = (init: RequestInit | undefined): JsonObject => {
  const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  return isObject(body) ? body : {};
};

const fetchFrom =
  (server: Server): typeof fetch =>
  async (address, init) => {
    const body = bodyOf(init);
    server.asked.push({ address, body });
    server.authorizations.push(new Headers(init?.headers).get("authorization"));
    return Response.json(await answerOf(server, body), { status: server.status });
  };

/** Gives the document the deployment a server would write into it. */
export const deploy = (deployment: unknown): void => {
  const data = document.createElement("script");
  data.setAttribute("type", "application/json");
  data.id = "deployment";
  data.textContent = JSON.stringify(deployment);
  document.head.replaceChildren(data);
};

/** A document as a server sends it, at the address of a page, in a time that stands still. */
export const prepare = (): void => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  history.replaceState(null, "", `${PATH}?query#hash`);
  deploy({ capability: CAPABILITY });
  const listen = vi.spyOn(window, "addEventListener");
  onTestFinished(() => {
    listen.mock.calls.forEach(([event, listener]) => {
      window.removeEventListener(event, listener);
    });
  });
};

export const discard = (): void => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
};

/** A server that has a page with one open thread, unless `scripts` say otherwise. */
const serverOf = (scripts: Partial<Server>): Server => ({
  open: opened(),
  heads: heads(),
  list: listed(thread()),
  change: result(thread()),
  status: 200,
  asked: [],
  authorizations: [],
  ...scripts,
});

/** A server that answers everything the document fetches. */
export const serving = (scripts: Partial<Server> = {}): Server => {
  const server = serverOf(scripts);
  vi.stubGlobal("fetch", fetchFrom(server));
  Object.assign(navigator, { locks: locksOf() });
  return server;
};

/** Mounts the shell, for whomever the browser keeps the session of. */
export const mountedHere = async (scripts: Partial<Server> = {}): Promise<Server> => {
  const server = serving(scripts);
  mountShell(document);
  await settle();
  return server;
};

/** Mounts the shell for a signed-in viewer. */
export const mounted = (scripts: Partial<Server> = {}): Promise<Server> => {
  keepSession(SESSION);
  return mountedHere(scripts);
};

/** Mounts the shell for an anonymous viewer. */
export const mountedAnonymously = (scripts: Partial<Server> = {}): Promise<Server> =>
  mountedHere({ open: result({ ...openedResult(), visitor: "anonymous" }), ...scripts });

/** The answer to an opening of a page with these permissions. */
export const permitting = (permissions: object): Answer => result({ ...openedResult(), permissions });

/** Moves the time on, by one wait of the host's poll unless `ms` says otherwise, and lets what is due run. */
export const pass = async (ms = 1000): Promise<void> => {
  vi.advanceTimersByTime(ms);
  await settle();
};

const present = <T>(found: T | null | undefined, name: string): T => {
  if (found === null || found === undefined) throw new Error(`There is no ${name}.`);
  return found;
};

export const find = (selector: string): HTMLElement => present(document.querySelector<HTMLElement>(selector), selector);

export const textOf = (selector: string): string | null => find(selector).textContent;

export const button = (label: string, within = "body"): HTMLButtonElement =>
  present([...find(within).querySelectorAll("button")].find(({ textContent }) => textContent.startsWith(label)), label);

export const boxIn = (within: string): HTMLTextAreaElement => present(find(within).querySelector("textarea"), within);

export const type = (within: string, text: string): void => {
  boxIn(within).value = text;
  boxIn(within).dispatchEvent(new Event("input"));
};

/** Types a comment into the form that starts a thread, and sends it. */
export const comment = async (text: string): Promise<void> => {
  type(START, text);
  button("Comment", START).click();
  await settle();
};

/** The window of the page in the frame. */
export const viewIn = (): Window => present(document.querySelector("iframe")?.contentWindow, "view");

/** The page in the frame: what it says reaches the shell, and what the shell posts to it is recorded. */
export const frameView = (): { say: (data: object) => void; posted: [unknown, unknown][] } => {
  const view = viewIn();
  const posted: [unknown, unknown][] = [];
  vi.spyOn(view, "postMessage").mockImplementation((message: unknown, origin?: unknown) => {
    posted.push([message, origin]);
  });
  const say = (data: object): void => {
    window.dispatchEvent(new MessageEvent("message", { source: view, origin: FRAME_ORIGIN, data }));
  };
  return { say, posted };
};

/** The changes of comments the server was asked for. */
export const changesOf = ({ asked }: Server): JsonObject[] =>
  asked.map(({ body }) => body).filter(({ operation }) => ["comments_start", "comments_reply", "comments_resolve"].includes(String(operation)));

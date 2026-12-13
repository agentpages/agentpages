import { docType } from "@agentpages/doc";
import { serve } from "@agentpages/host";
import { type Capability, CapabilitySchema, type Document, EXTENSION_ID, type Thread, TOOL_SCHEMAS } from "@agentpages/protocol";
import { createShell, httpLink, type Framed, type Screen, type Shell, type ShellLink } from "@agentpages/shell";
import { agentOf, called, get, ORIGIN, published, type Server, sessionOf, started } from "./app.ts";
import { counter } from "./bridge.ts";
import { gate, settle } from "./host.ts";
import { inTurn, op, PAGE, resultOf, uuid } from "./store.ts";
import { type ViewedDoc, viewDoc } from "./viewed-doc.ts";

export const DOC_HTML = "<!doctype html><title>Document</title>";

/** A server whose user's agent published a document with these paragraphs, by their ids. */
export interface Publication {
  server: Server;
  /** The link of the page. */
  url: string;
  /** Puts a paragraph of an id. */
  write: (id: string, text: string) => Promise<void>;
  /** What each paragraph says, by its id. */
  read: () => Promise<Record<string, unknown>>;
  comments: () => Promise<Thread[]>;
  reply: (threadId: string, body: string) => Promise<void>;
}

const textOf = ({ data }: Document): unknown => data.content;

/** The contents of a paragraph that says `text`. */
export const saying = (text: string): object[] => [{ text }];

const agentIn = (server: Server): Omit<Publication, "server" | "url"> => {
  const opIds = counter();
  const opId = (): string => op(200 + opIds());
  return {
    write: async (id, text) => {
      const data = { parent: null, index: id, kind: "paragraph", content: saying(text) };
      await called(server, ["state_commit", { pageId: PAGE, scope: "page", opId: opId(), ops: [{ op: "put", collection: "blocks", id, data }] }]);
    },
    read: async () => {
      const result = await called(server, ["state_list", { pageId: PAGE, scope: "page", collection: "blocks" }]);
      const { documents } = resultOf(TOOL_SCHEMAS.state_list.result, { kind: "result", result });
      return Object.fromEntries(documents.map((document) => [document.id, textOf(document)]));
    },
    comments: async () => resultOf(TOOL_SCHEMAS.comments_list.result, { kind: "result", result: await called(server, ["comments_list", { pageId: PAGE }]) }).threads,
    reply: async (threadId, body) => {
      await called(server, ["comments_reply", { pageId: PAGE, threadId, opId: opId(), body }]);
    },
  };
};

export const publication = async (texts: Record<string, string>): Promise<Publication> => {
  const server = await started({ types: [docType(DOC_HTML)] });
  const { types } = resultOf(TOOL_SCHEMAS.types_list.result, { kind: "result", result: await called(server, ["types_list", {}]) });
  const { typeId, version: typeVersion } = types[0] ?? { typeId: "none", version: 0 };
  const url = await published(server, { content: { kind: "type", typeId, typeVersion } });
  const agent = agentIn(server);
  await inTurn(Object.entries(texts), ([id, text]) => agent.write(id, text));
  return { server, url, ...agent };
};

/** The page of a publication, open in the browser of the server's user. */
export interface Visit extends ViewedDoc {
  shell: Shell;
  screen: () => Screen;
  /** What proves who the person is. */
  proof: string;
  /** The frame of the page, and what is in it. */
  frame: () => Framed | undefined;
  html: () => Promise<string>;
  /** Lets time pass until `holds`. */
  until: (holds: () => boolean | Promise<boolean>) => Promise<void>;
}

const capabilityOf = async (server: Server): Promise<Capability> => {
  const result = (await agentOf(server)).getServerCapabilities()?.extensions?.[EXTENSION_ID];
  return resultOf(CapabilitySchema, { kind: "result", result });
};

/** The link of a browser on the main origin. */
const linkTo = ({ app }: Server, session: string): ShellLink => {
  const fetch: typeof globalThis.fetch = (url, init) => {
    const request = new Request(url, init);
    request.headers.set("origin", ORIGIN);
    return app.fetch(request);
  };
  return httpLink({ fetch, origin: ORIGIN, session, timeoutMs: 30_000, onReach: () => {}, onSignedOut: () => {} });
};

const passing =
  (advance: (ms: number) => void): Visit["until"] =>
  async (holds) => {
    const pass = async (): Promise<void> => {
      if (await holds()) return;
      advance(100);
      await settle();
      await pass();
    };
    await pass();
  };

/** Signs in and opens the page: the shell, a host and the view of a document, with everything but a DOM. */
export const visit = async ({ server, url }: Publication): Promise<Visit> => {
  const [proof, capability] = [await sessionOf(server), await capabilityOf(server)];
  const link = linkTo(server, proof);
  const [ids, frames, screens]: [() => number, Framed[], Screen[]] = [counter(), [], []];
  const opening = gate<Shell>();
  const view = await viewDoc((ports) => {
    const shell = createShell({
      link,
      url,
      capability,
      now: () => 0,
      id: () => uuid(500 + ids()),
      wait: (ms) => new Promise((resolve) => { ports.timers.after(ms, resolve); }),
      embed: (framed, on) => {
        frames.push(framed);
        const mounted = serve({ link, url, viewId: uuid(700), capability, on, version: framed.version, access: framed.access }, ports);
        return { close: () => mounted.close(), remove: () => void mounted.close() };
      },
      openLink: () => false,
      show: (screen) => { screens.push(screen); },
    });
    shell.open();
    opening.open(shell);
  });
  const frame = (): Framed | undefined => frames.at(-1);
  const html = async (): Promise<string> => (await get(server.app, [String(frame()?.src)])).text();
  return { ...view, shell: await opening.promise, screen: () => screens.at(-1) ?? {}, proof, frame, html, until: passing(view.advance) };
};

import { type Network, startProxy } from "@agentpages/renderer";
import { once } from "node:events";
import { createServer, type IncomingMessage, request, type ServerResponse } from "node:http";
import { connect, Socket } from "node:net";
import type { Duplex } from "node:stream";
import { onTestFinished } from "vitest";
import { portOf } from "./sockets.ts";

const DEPLOYMENT = "http://localhost:4747";

/** A server on this computer, which stands in for every host a page reaches. */
const standIn = async (answer: (incoming: IncomingMessage, outgoing: ServerResponse) => void): Promise<number> => {
  const server = createServer(answer).listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return portOf(server);
};

export interface Proxied {
  /** Where the proxy listens. */
  listens: unknown;
  port: number;
  /** Every address the proxy dialed, and its port. */
  dialed: string[];
  /** Every name the proxy looked up. */
  asked: string[];
}

interface Proxying {
  /** The origin of the server whose pages the browser takes pictures of. */
  deployment?: string;
  /** The address of a name. The answer may be another one each time. */
  lookup?: (name: string) => string;
  answer?: (incoming: IncomingMessage, outgoing: ServerResponse) => void;
  own?: string[];
}

const dialing = (port: number, dialed: string[]): Network["dial"] => async (to) => {
  dialed.push(`${to.host} ${to.port}`);
  const socket = connect(port, "127.0.0.1");
  await once(socket, "connect");
  return socket;
};

/** A proxy whose every connection ends at a server of the test, whatever address it dialed. */
export const proxied = async ({ deployment = DEPLOYMENT, lookup = (name) => name, answer = (_, outgoing) => { outgoing.end("reached"); }, own = [] }: Proxying = {}): Promise<Proxied> => {
  const [dialed, asked]: [string[], string[]] = [[], []];
  const server = await startProxy({
    deployment,
    lookup: (name) => {
      asked.push(name);
      return Promise.resolve().then(() => ({ address: lookup(name) }));
    },
    dial: dialing(await standIn(answer), dialed),
    own: () => own,
  });
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return { listens: server.address(), port: portOf(server), dialed, asked };
};

export interface Got {
  status: number;
  headers: IncomingMessage["headers"];
  text: string;
}

const REFUSED = "refused";

export interface Tunnel {
  outcome: string;
  socket: Duplex;
}

const gotFrom = async (incoming: IncomingMessage): Promise<Got | typeof REFUSED> => ({
  status: Number(incoming.statusCode),
  headers: incoming.headers,
  text: Buffer.concat(await incoming.toArray()).toString(),
});

/** What a browser gets from the proxy for a plain URL: an answer, or nothing at all. */
export const fetched = ({ port }: Proxied, [url, method, body]: [string, string?, string?]): Promise<Got | typeof REFUSED> =>
  new Promise((resolve) => {
    const asked = request({ port, host: "127.0.0.1", path: url, method: method ?? "GET", headers: { host: URL.canParse(url) ? new URL(url).host : "none", "proxy-connection": "keep-alive" } });
    asked.once("error", () => {
      resolve(REFUSED);
    });
    asked.once("response", (incoming) => {
      resolve(gotFrom(incoming).catch(() => REFUSED));
    });
    asked.end(body);
  });

/** How a tunnel to `host:port` goes: what came of it, and its socket when there is one. */
export const tunneled = ({ port }: Proxied, target: string): Promise<Tunnel> =>
  new Promise((resolve) => {
    const asked = request({ port, host: "127.0.0.1", method: "CONNECT", path: target });
    asked.once("error", () => {
      resolve({ outcome: REFUSED, socket: new Socket() });
    });
    asked.once("connect", (incoming, socket) => {
      resolve({ outcome: String(incoming.statusCode), socket });
    });
    asked.end();
  });

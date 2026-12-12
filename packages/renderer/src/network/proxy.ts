import { once } from "node:events";
import { type ClientRequest, createServer, type IncomingMessage, request, type Server, type ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { pipeline } from "node:stream/promises";
import { type Network, reach } from "./reach.js";

const ESTABLISHED = "HTTP/1.1 200 Connection established\r\n\r\n";

const answerTo = (asked: ClientRequest): Promise<IncomingMessage> =>
  new Promise((resolve, reject) => {
    asked.once("response", resolve).once("error", reject);
  });

/** Passes on a plain request, which names its whole URL. */
const forward = async (network: Network, [incoming, outgoing]: [IncomingMessage, ServerResponse]): Promise<void> => {
  const { method, headers } = incoming;
  const url = new URL(String(incoming.url));
  const socket = await reach(url, network);
  const { "proxy-connection": _hop, ...passed } = headers;
  const asked = request({ createConnection: () => socket, method, path: `${url.pathname}${url.search}`, headers: { ...passed, connection: "close" } });
  const [response] = await Promise.all([answerTo(asked), pipeline(incoming, asked)]);
  outgoing.writeHead(Number(response.statusCode), response.rawHeaders);
  await pipeline(response, outgoing);
};

/** Passes on whatever the browser and the host at `CONNECT host:port` say to each other. */
const tunnel = async (network: Network, [{ url }, browser]: [IncomingMessage, Duplex]): Promise<void> => {
  const socket = await reach(new URL(`tcp://${url}`), network);
  browser.write(ESTABLISHED);
  await pipeline(browser, socket, browser);
};

/**
 * Starts the proxy through which a browser makes every connection, on a port of the loopback interface. A connection
 * to an address that a page may not reach is closed without an answer, whoever asked for it: the page itself, a
 * redirect, or a name that is looked up again.
 */
export const startProxy = async (network: Network): Promise<Server> => {
  const server = createServer((incoming, outgoing) => {
    forward(network, [incoming, outgoing]).catch(() => incoming.socket.destroy());
  });
  server.on("connect", (incoming, browser) => {
    tunnel(network, [incoming, browser]).catch(() => browser.destroy());
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
};

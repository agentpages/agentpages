import { randomInt } from "node:crypto";
import { once } from "node:events";
import { type Agent, type IncomingMessage, request, type RequestOptions } from "node:http";
import { connect, createServer, type Server, type Socket } from "node:net";
import { setImmediate } from "node:timers/promises";

/** The port of a server that listens. */
export const portOf = (server: Server): number => {
  const address = server.address();
  return typeof address === "string" ? 0 : Number(address?.port);
};

const listening = async (host: string, port: number): Promise<Server> => {
  const server = createServer().listen(port, host);
  await once(server, "listening");
  return server;
};

const closed = async (server: Server): Promise<void> => {
  server.close();
  await once(server, "close");
};

/** Above the ports of well-known servers, and below those a system gives to whoever asks for any. */
const PORTS = [10_000, 32_768] as const;

const isFree = (host: string, port: number): Promise<boolean> => listening(host, port).then(closed).then(() => true, () => false);

/** A port nothing listens on, at either loopback address. The system gives it to no other process, before a test uses it or after. */
export const freePort = async (): Promise<number> => {
  const port = randomInt(...PORTS);
  return (await isFree("127.0.0.1", port)) && (await isFree("::1", port)) ? port : freePort();
};

/** A server of something else, which keeps a port to itself at one loopback address. */
export const occupying = async (host: string): Promise<{ server: Server; port: number }> => {
  const port = await freePort();
  return { server: await listening(host, port), port };
};

export interface Asked extends RequestOptions {
  port: number;
  body?: string;
  agent?: Agent;
}

export interface Got {
  status: number | undefined;
  text: string;
}

const received = async (incoming: IncomingMessage): Promise<Got> => ({
  status: incoming.statusCode,
  text: Buffer.concat(await incoming.toArray()).toString(),
});

/** A request over a socket, whose `Host` a test may choose. */
export const ask = async ({ body = "", ...options }: Asked): Promise<Got> =>
  received(
    await new Promise<IncomingMessage>((resolve, reject) => {
      request({ host: "127.0.0.1", headers: { host: `localhost:${options.port}` }, ...options }, resolve)
        .once("error", reject)
        .end(body);
    }),
  );

/** A connection that sent `text`. */
export const socketTo = async (port: number, text: string): Promise<Socket> => {
  const socket = connect(port, "127.0.0.1");
  await once(socket, "connect");
  socket.write(text);
  return socket;
};

/** Everything a connection receives from now on. */
export const receivedBy = (socket: Socket): (() => string) => {
  const texts: string[] = [];
  socket.on("data", (bytes) => {
    texts.push(String(bytes));
  });
  return () => texts.join("");
};

/** Resolves once `condition` holds, whatever the timers of the test do. */
export const until = async (condition: () => boolean): Promise<void> => {
  if (condition()) return;
  await setImmediate();
  await until(condition);
};

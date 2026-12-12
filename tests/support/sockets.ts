import { once } from "node:events";
import { type Agent, type IncomingMessage, request, type RequestOptions } from "node:http";
import { connect, createServer, type Server, type Socket } from "node:net";
import { setImmediate } from "node:timers/promises";

/** The port of a server that listens. */
export const portOf = (server: Server): number => {
  const address = server.address();
  return typeof address === "string" ? 0 : Number(address?.port);
};

/** A server of something else, which keeps a port to itself. */
export const occupying = async (host: string): Promise<{ server: Server; port: number }> => {
  const server = createServer().listen(0, host);
  await once(server, "listening");
  return { server, port: portOf(server) };
};

/** A port nothing listens on. */
export const freePort = async (): Promise<number> => {
  const { server, port } = await occupying("127.0.0.1");
  server.close();
  await once(server, "close");
  return port;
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

/** Resolves once `condition` holds, whatever the timers of the test do. */
export const until = async (condition: () => boolean): Promise<void> => {
  if (condition()) return;
  await setImmediate();
  await until(condition);
};

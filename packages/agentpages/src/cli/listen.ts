import { createServer, type Server } from "node:http";
import { because } from "./attempt.js";
import { exchange, type ServedApp } from "./exchange.js";

const LOOPBACK = ["127.0.0.1", "::1"];

const GRACE_MS = 5000;

const bound = (server: Server, { port, host }: { port: number; host: string }): Promise<void> =>
  new Promise((resolve, reject) => {
    server.once("error", (error) => {
      reject(because(`Port ${port} cannot be used. Choose another with --port`, error));
    });
    server.listen(port, host, resolve);
  });

/** Closes a server once its requests are answered, or after 5 seconds. */
const closed = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => {
      server.closeAllConnections();
    }, GRACE_MS);
    server.close(() => {
      clearTimeout(timer);
      resolve();
    });
  });

/** A server that keeps no connection once it is closing and has answered. */
const serverOf = (served: ServedApp): Server => {
  const server = createServer((incoming, outgoing) => {
    void exchange(served, [incoming, outgoing])
      .catch(() => outgoing.destroy())
      .finally(() => {
        if (!server.listening) server.closeIdleConnections();
      });
  });
  return server;
};

export interface Listening {
  port: number;
  /** Runs while the server listens, and then it stops. */
  meanwhile: () => Promise<void>;
}

/** Serves an app on this computer only. */
export const listen = async (served: ServedApp, { port, meanwhile }: Listening): Promise<void> => {
  const servers = LOOPBACK.map((host) => ({ host, server: serverOf(served) }));
  try {
    await Promise.all(servers.map(({ host, server }) => bound(server, { port, host })));
    await meanwhile();
  } finally {
    await Promise.all(servers.map(({ server }) => closed(server)));
  }
};

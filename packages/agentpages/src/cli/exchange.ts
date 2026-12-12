import type { IncomingMessage, ServerResponse } from "node:http";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { App } from "../app/options.js";

type Chunks = AsyncIterableIterator<unknown>;

const bodyOf = (chunks: Chunks): ReadableStream =>
  new ReadableStream({
    pull: async (controller) => {
      const chunk = await chunks.next();
      if (chunk.done === true) controller.close();
      else controller.enqueue(chunk.value);
    },
  });

/** The request, at the host that its `Host` header names and under the scheme of the server, which a proxy in front takes off. It throws when that makes no request. */
const requestOf = ({ method, url, headers }: IncomingMessage, { origin, chunks }: { origin: string; chunks: Chunks }): Request => {
  const body = method === "POST" ? bodyOf(chunks) : null;
  const named = Object.entries(headers).map(([name, value]): [string, string] => [name, String(value)]);
  const init = { method: String(method), headers: named, body, duplex: "half" };
  return new Request(`${new URL(origin).protocol}//${headers.host}${url}`, init);
};

/** Reads what is left of a request, so that the connection can go on. */
const drain = (chunks: Chunks): Promise<void> =>
  pipeline(
    chunks,
    new Writable({
      write: (_chunk, ...[, done]) => {
        done();
      },
    }),
  );

/** An app, and the origin it serves. */
export interface ServedApp {
  app: App;
  origin: string;
}

/** Answers one request of a socket. It rejects when the request makes no sense or its sender goes away. */
export const exchange = async ({ app, origin }: ServedApp, [incoming, outgoing]: [IncomingMessage, ServerResponse]): Promise<void> => {
  const chunks: Chunks = incoming[Symbol.asyncIterator]();
  const { status, headers, body } = await app.fetch(requestOf(incoming, { origin, chunks }));
  outgoing.writeHead(status, Object.fromEntries(headers));
  await pipeline(body ?? [], outgoing);
  await drain(chunks);
};

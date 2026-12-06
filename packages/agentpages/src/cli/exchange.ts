import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import type { App } from "../app/options.js";

const bodyOf = (incoming: IncomingMessage): ReadableStream => {
  const chunks = incoming[Symbol.asyncIterator]();
  return new ReadableStream({
    pull: async (controller) => {
      const chunk = await chunks.next();
      if (chunk.done === true) controller.close();
      else controller.enqueue(chunk.value);
    },
  });
};

/** The request, at the host that its `Host` header names. It throws when that makes no request. */
const requestOf = (incoming: IncomingMessage): Request => {
  const { method, url, headers } = incoming;
  const body = method === "POST" ? bodyOf(incoming) : null;
  const named = Object.entries(headers).map(([name, value]): [string, string] => [name, String(value)]);
  const init = { method: String(method), headers: named, body, duplex: "half" };
  return new Request(`http://${headers.host}${url}`, init);
};

/** Reads what is left of a request, so that the connection can go on. */
const drain = async ({ body }: Request): Promise<void> => {
  await body?.pipeTo(new WritableStream());
};

/** Answers one request of a socket. It rejects when the request makes no sense or its sender goes away. */
export const exchange = async (app: App, [incoming, outgoing]: [IncomingMessage, ServerResponse]): Promise<void> => {
  const request = requestOf(incoming);
  const { status, headers, body } = await app.fetch(request);
  outgoing.writeHead(status, Object.fromEntries(headers));
  await pipeline(body ?? [], outgoing);
  await drain(request);
};

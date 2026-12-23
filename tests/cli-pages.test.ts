import { expect, test } from "vitest";
import { viewAt } from "./support/app.ts";
import { publish } from "./support/cli-page.ts";
import { DOC_VIEW, newPlace, SLIDES_VIEW, stopped, WHITEBOARD_VIEW } from "./support/cli.ts";
import { docTypeOfCommand } from "./support/doc-type.ts";
import { isObject } from "./support/json.ts";
import { ask } from "./support/sockets.ts";
import { HTML, PAGE } from "./support/store.ts";

/** The address of the view of a page, for an anonymous viewer. */
const frameOf = async (port: number, url: string): Promise<URL> => {
  const headers = { host: `localhost:${port}`, origin: `http://localhost:${port}`, "content-type": "application/json" };
  const { text } = await ask({ port, path: "/open", method: "POST", headers, body: JSON.stringify({ url, requestId: "request" }) });
  const answer: unknown = JSON.parse(text);
  return new URL(viewAt(String(isObject(answer) && isObject(answer.result) ? answer.result.src : text)));
};

test.each([
  ["a page", { text: HTML, content: { kind: "html", html: HTML } }],
  ["a document", { text: docTypeOfCommand(DOC_VIEW).content.html, content: { kind: "type", typeId: "doc", typeVersion: 1 } }],
  ["a board", { text: WHITEBOARD_VIEW, content: { kind: "type", typeId: "whiteboard", typeVersion: 1 } }],
  ["a deck", { text: SLIDES_VIEW, content: { kind: "type", typeId: "slides", typeVersion: 1 } }],
])("[CMD-7] %s an agent published is there for a browser, after a restart too", async (_, { text, content }) => {
  const { start } = await newPlace();
  const first = await start();
  const url = await publish(first, content);
  await stopped(first);
  const { port } = await start();
  const shell = await ask({ port, path: new URL(url).pathname });
  const src = await frameOf(port, url);
  const frame = await ask({ port, path: src.pathname, headers: { host: src.host } });

  expect(shell.status).toBe(200);
  expect(src.host).toBe(`${PAGE}.localhost:${port}`);
  expect(frame).toStrictEqual({ status: 200, text });
});

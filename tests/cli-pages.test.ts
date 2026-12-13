import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { clientOf, type Command, DOC_VIEW, newPlace, SLIDES_VIEW, stopped, WHITEBOARD_VIEW } from "./support/cli.ts";
import { isObject } from "./support/json.ts";
import { ask } from "./support/sockets.ts";
import { HTML, op, PAGE, resultOf } from "./support/store.ts";

/** Publishes a page that anyone with its link may read, and resolves with the link. */
const publish = async (command: Command, content: Record<string, unknown>): Promise<string> => {
  const agent = await clientOf(command);
  await agent.callTool({ name: "pages_publish", arguments: { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Page", content } });
  const { structuredContent } = await agent.callTool({ name: "pages_set_access", arguments: { opId: op(2), pageId: PAGE, access: "link-read" } });
  await agent.close();
  return resultOf(TOOL_SCHEMAS.pages_set_access.result, { kind: "result", result: structuredContent }).url;
};

/** The address of the frame of a page, for an anonymous viewer. */
const frameOf = async (port: number, url: string): Promise<URL> => {
  const headers = { host: `localhost:${port}`, origin: `http://localhost:${port}`, "content-type": "application/json" };
  const { text } = await ask({ port, path: "/open", method: "POST", headers, body: JSON.stringify({ url, requestId: "request" }) });
  const answer: unknown = JSON.parse(text);
  return new URL(String(isObject(answer) && isObject(answer.result) ? answer.result.src : text));
};

test.each([
  ["a page", { text: HTML, content: { kind: "html", html: HTML } }],
  ["a document", { text: DOC_VIEW, content: { kind: "type", typeId: "doc", typeVersion: 1 } }],
  ["a deck", { text: SLIDES_VIEW, content: { kind: "type", typeId: "slides", typeVersion: 1 } }],
  ["a board", { text: WHITEBOARD_VIEW, content: { kind: "type", typeId: "whiteboard", typeVersion: 1 } }],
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

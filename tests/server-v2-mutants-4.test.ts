import type { FrameChannel } from "@agentpages/client";
import { edit, schema } from "@agentpages/prose";
import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { AT_REST, CAPABILITY as CLIENT_CAPABILITY, type Connected, connected, rest } from "./support/client.ts";
import { readable } from "./support/downloads.ts";
import { call, op, PAGE, publishing, resultOf, uuid } from "./support/store.ts";

const docWithExistingVisuals = (): ReturnType<typeof schema.nodes.doc.create> =>
  schema.nodes.doc.create({}, [
    schema.nodes.textblock.create({ id: "aaaaa", kind: "code", language: "mermaid" }, schema.text("not a diagram")),
    schema.nodes.picture.create({ id: "bbbbb", file: "existing-png", alt: "existing", caption: "" }),
    schema.nodes.textblock.create({ id: "ccccc" }, schema.text("hello")),
  ]);

const frameSession = async (): Promise<{ made: Connected; channel: FrameChannel }> => {
  const made = await connected({ ...CLIENT_CAPABILITY, frames: {} });
  if (made.client.frames === undefined) throw new Error("Expected frames capability.");
  const opening = made.client.frames.open("https://pages.test/p/child");
  await made.host.answer("agentpages/frames/open", { frame: "f-2", src: "https://f.pages.test/", title: "Child", access: "link-read" });
  const opened = await opening;
  if (!opened.ok) throw new Error("Expected frame open to succeed.");
  return { made, channel: opened.value.channel };
};

test("[PROSE-15] editing another block ignores unchanged broken visuals and unchanged picture files", () => {
  const result = edit(docWithExistingVisuals(), {
    ops: [{ op: "insert", at: { root: true }, side: "end", content: { text: "added" } }],
    random: () => 0.5,
    names: { tabs: [], enums: [], people: [], me: "u1" },
    by: { id: "agent" },
  });
  expect(result).toMatchObject({ files: [] });
});

test("[HOST-27] client frame channel sends messages and ignores notifications for frames without listeners", async () => {
  const { made, channel } = await frameSession();
  channel.send({ ping: 1 });
  const sent = await made.host.next();
  expect(sent).toMatchObject({ method: "agentpages/frames/send", params: { frame: "f-2", message: { ping: 1 } } });
  await made.host.send({ jsonrpc: "2.0", method: "agentpages/frames/receive", params: { frame: "f-unheard", message: "ignored" } });
  expect(await rest(made)).toEqual(AT_REST);
});

test("[STATE-21] doc_edit without page id embeds skips empty batch storage reads", async () => {
  const doc = await readable();
  const points: string[] = [];
  doc.target.plan((point) => points.push(point));
  const edited = await call(doc.target, [
    "doc_edit",
    { opId: op(20), pageId: PAGE, ops: [{ op: "insert", at: { root: true }, side: "end", content: { text: "plain" } }] },
  ]);
  expect(edited.kind).toBe("result");
  expect(points.filter((point) => point === "getMany")).toHaveLength(2);
});

test("[STATE-21] doc_edit rewrites page id embeds with leading whitespace after opening brace", async () => {
  const doc = await readable();
  const childId = uuid(3);
  const child = resultOf(TOOL_SCHEMAS.pages_publish.result, await call(doc.target, ["pages_publish", publishing({ page: 3, baseVersion: 0, op: 21 })]));
  const inserted = await call(doc.target, [
    "doc_edit",
    { pageId: PAGE, opId: op(22), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: `::page{ id="${childId}"}` } }] },
  ]);
  const read = resultOf(TOOL_SCHEMAS.doc_read.result, await call(doc.target, ["doc_read", { pageId: PAGE, view: { kind: "document" }, tab: "main" }]));
  expect([inserted.kind, read.text.includes(`::page{url="${child.url}"}`)]).toStrictEqual(["result", true]);
});

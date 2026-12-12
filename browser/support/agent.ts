import { type Schema, type Thread, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { randomUUID } from "node:crypto";
import { blocksIn } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import type { Text } from "yjs";
import { agentAt, type Deployment } from "../../tests/support/agent.ts";
import { bodyOf, type Said, updateBy, writeIn } from "../../tests/support/body.ts";

/** A document that an agent published. */
export interface Doc {
  pageId: string;
  url: string;
  /** Writes a paragraph: at the end, or in place of the one with its id. A link is the whole paragraph. */
  write: (id: string, said: Said) => Promise<void>;
  /** Every block: its kind, its text and, when it is deeper than others, how deep. */
  read: () => Promise<string[]>;
  body: () => Promise<Text>;
  threads: () => Promise<Thread[]>;
  /** The document as an agent reads it, without the lines of ids. */
  markdown: () => Promise<string>;
  /** The document as an agent reads it, with the lines of ids but not their hashes. */
  text: () => Promise<string>;
  /** Stores a file of the page as an agent does. */
  put: (file: { id: string; mimeType: string; bytes: Uint8Array }) => Promise<void>;
  /** Edits the document as an agent does, and returns the lines of what changed. */
  edit: (...ops: unknown[]) => Promise<string>;
}

type Call = <T>(schema: Schema<T>, request: [string, Record<string, unknown>]) => Promise<T>;

const callerAt = async (deployment: Deployment): Promise<Call> => {
  const agent = await agentAt(deployment);
  return async (schema, [name, input]) => {
    const { structuredContent } = await agent.callTool({ name, arguments: input });
    const checked = validate(schema, structuredContent);
    if (!checked.ok) throw new Error(`${name} failed: ${JSON.stringify(structuredContent)}`);
    return checked.value;
  };
};

const MAIN_TEXT = { collection: "body", id: "main" };

const lineOf = ({ attrs, textContent }: Node): string => {
  const depth = Number(attrs.depth);
  return `${String(attrs.kind)}: ${textContent}${depth === 0 ? "" : ` < ${String(depth)}`}`;
};

const docAt = (call: Call, { pageId, url }: Pick<Doc, "pageId" | "url">): Doc => {
  const body = async (): Promise<Text> =>
    bodyOf((await call(TOOL_SCHEMAS.state_get.result, ["state_get", { pageId, scope: "page", ...MAIN_TEXT }])).state);
  return {
    pageId,
    url,
    body,
    read: async () => blocksIn(await body()).map(lineOf),
    write: async (id, said) => {
      const now = await body();
      const update = updateBy(now, () => { writeIn(now, [id, said]); });
      await call(TOOL_SCHEMAS.state_commit.result, ["state_commit", { pageId, scope: "page", opId: randomUUID(), ops: [{ op: "merge", ...MAIN_TEXT, update }] }]);
    },
    threads: async () => (await call(TOOL_SCHEMAS.comments_list.result, ["comments_list", { pageId }])).threads,
    put: async ({ id, mimeType, bytes }) => {
      await call(TOOL_SCHEMAS.files_put.result, ["files_put", { opId: randomUUID(), pageId, id, name: id, mimeType, blob: Buffer.from(bytes).toString("base64") }]);
    },
    edit: async (...ops) => (await call(TOOL_SCHEMAS.doc_edit.result, ["doc_edit", { opId: randomUUID(), pageId, ops }])).text,
    text: async () => {
      const { text } = await call(TOOL_SCHEMAS.doc_read.result, ["doc_read", { pageId, view: { kind: "document" } }]);
      return text.split("\n").slice(1).map((line) => line.replace(/^@\w+ [0-9a-f]{8} ?/u, "@ ").trimEnd()).join("\n");
    },
    markdown: async () => {
      const { text } = await call(TOOL_SCHEMAS.doc_read.result, ["doc_read", { pageId, view: { kind: "document" } }]);
      return text.split("\n").filter((line) => !line.startsWith("@")).join("\n");
    },
  };
};

/** Publishes documents as the agent of a deployment's user. */
export interface Agent {
  /** Publishes a document with these paragraphs, by their ids. */
  publish: (paragraphs?: Record<string, Said>) => Promise<Doc>;
  /** Publishes a page of HTML, and resolves with its id. */
  publishHtml: (html: string) => Promise<string>;
  /** Lets anyone with the link of a page view it. */
  share: (pageId: string) => Promise<void>;
}

export const agentOn = async (deployment: Deployment): Promise<Agent> => {
  const call = await callerAt(deployment);
  return {
    publish: async (paragraphs = {}) => {
      const pageId = randomUUID();
      const content = { kind: "type", typeId: "doc", typeVersion: 1 };
      const { url } = await call(TOOL_SCHEMAS.pages_publish.result, ["pages_publish", { opId: randomUUID(), pageId, baseVersion: 0, title: "Plan", content }]);
      const doc = docAt(call, { pageId, url });
      await Object.entries(paragraphs).reduce((before, [id, text]) => before.then(() => doc.write(id, text)), Promise.resolve());
      return doc;
    },
    publishHtml: async (html) => {
      const pageId = randomUUID();
      await call(TOOL_SCHEMAS.pages_publish.result, ["pages_publish", { opId: randomUUID(), pageId, baseVersion: 0, title: "Sales", content: { kind: "html", html } }]);
      return pageId;
    },
    share: async (pageId) => {
      await call(TOOL_SCHEMAS.pages_set_access.result, ["pages_set_access", { opId: randomUUID(), pageId, access: "link-read" }]);
    },
  };
};

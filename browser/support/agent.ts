import { type FileInfo, fromBase64, type Schema, type Thread, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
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
  /** A tab as an agent reads it, `main` without one, without the lines of ids. */
  markdown: (tab?: string) => Promise<string>;
  /** Calls a tool on the document, and returns what it answered, failures too. */
  tool: (name: string, input: Record<string, unknown>) => Promise<unknown>;
  /** The document as an agent reads it, with the lines of ids but not their hashes. */
  text: () => Promise<string>;
  /** Stores a file of the page as an agent does. */
  put: (file: { id: string; mimeType: string; bytes: Uint8Array }) => Promise<void>;
  /** Edits the document as an agent does, and returns the lines of what changed. */
  edit: (...ops: unknown[]) => Promise<string>;
  /** The same in another tab. */
  editIn: (tab: string, ops: unknown[]) => Promise<string>;
  /** Reads the document as an agent does: a view of a tab, or of `main`. */
  view: (view: unknown, tab?: string) => Promise<string>;
  /** Changes documents beside the text, such as tabs and lists of choices, in one commit. */
  commit: (...ops: unknown[]) => Promise<void>;
  /** Lets anyone with the link read the document, and returns the link. */
  shareToRead: () => Promise<string>;
  /** The files that the page holds. */
  files: () => Promise<FileInfo[]>;
  /** The bytes of `main` exported in a format of the type. */
  file: (format: string) => Promise<Uint8Array>;
}

type Call = <T>(schema: Schema<T>, request: [string, Record<string, unknown>]) => Promise<T>;

type Raw = (name: string, input: Record<string, unknown>) => Promise<unknown>;

const callerAt = async (deployment: Deployment): Promise<{ call: Call; raw: Raw }> => {
  const agent = await agentAt(deployment);
  const raw: Raw = async (name, input) => (await agent.callTool({ name, arguments: input })).structuredContent;
  return {
    raw,
    call: async (schema, [name, input]) => {
      const structuredContent = await raw(name, input);
      const checked = validate(schema, structuredContent);
      if (!checked.ok) throw new Error(`${name} failed: ${JSON.stringify(structuredContent)}`);
      return checked.value;
    },
  };
};

const MAIN_TEXT = { collection: "body", id: "main" };

const lineOf = ({ attrs, textContent }: Node): string => {
  const depth = Number(attrs.depth);
  return `${String(attrs.kind)}: ${textContent}${depth === 0 ? "" : ` < ${String(depth)}`}`;
};

type Address = Pick<Doc, "pageId" | "url">;

const docAt = ({ call, raw }: { call: Call; raw: Raw }, { pageId, url }: Address): Doc => {
  const body = async (): Promise<Text> =>
    bodyOf((await call(TOOL_SCHEMAS.state_get.result, ["state_get", { pageId, scope: "page", ...MAIN_TEXT }])).state);
  const editIn = async (tab: string, ops: unknown[]): Promise<string> =>
    (await call(TOOL_SCHEMAS.doc_edit.result, ["doc_edit", { opId: randomUUID(), pageId, tab, ops }])).text;
  const view = async (asked: unknown, tab = "main"): Promise<string> => (await call(TOOL_SCHEMAS.doc_read.result, ["doc_read", { pageId, view: asked, tab }])).text;
  return {
    pageId,
    url,
    body,
    tool: (name, input) => raw(name, { pageId, ...input }),
    view,
    read: async () => blocksIn(await body()).map(lineOf),
    write: async (id, said) => {
      const now = await body();
      const update = updateBy(now, () => { writeIn(now, [id, said]); });
      await call(TOOL_SCHEMAS.state_commit.result, ["state_commit", { pageId, scope: "page", opId: randomUUID(), ops: [{ op: "merge", ...MAIN_TEXT, update }] }]);
    },
    threads: async () => (await call(TOOL_SCHEMAS.comments_list.result, ["comments_list", { pageId }])).threads,
    commit: async (...ops) => {
      await call(TOOL_SCHEMAS.state_commit.result, ["state_commit", { pageId, scope: "page", opId: randomUUID(), ops }]);
    },
    shareToRead: async () => (await call(TOOL_SCHEMAS.pages_set_access.result, ["pages_set_access", { opId: randomUUID(), pageId, access: "link-read" }])).url,
    files: async () => (await call(TOOL_SCHEMAS.files_list.result, ["files_list", { pageId }])).files,
    file: async (format) => {
      const fileId = `export-${format}`;
      await call(TOOL_SCHEMAS.pages_export.result, ["pages_export", { opId: randomUUID(), pageId, fileId, name: `Plan.${format}`, format }]);
      return fromBase64((await call(TOOL_SCHEMAS.files_get.result, ["files_get", { pageId, id: fileId }])).blob);
    },
    edit: (...ops) => editIn("main", ops),
    editIn,
    put: async ({ id, mimeType, bytes }) => {
      await call(TOOL_SCHEMAS.files_put.result, ["files_put", { opId: randomUUID(), pageId, id, name: id, mimeType, blob: Buffer.from(bytes).toString("base64") }]);
    },
    text: async () => (await view({ kind: "document" })).split("\n").slice(1).map((line) => line.replace(/^@\w+ [0-9a-f]{8} ?/u, "@ ").trimEnd()).join("\n"),
    markdown: async (tab) => (await view({ kind: "document" }, tab)).split("\n").filter((line) => !line.startsWith("@")).join("\n"),
  };
};

/** Publishes documents as the agent of a deployment's user. */
export interface Agent {
  /** Publishes a document with these paragraphs, by their ids. */
  publish: (paragraphs?: Record<string, Said>) => Promise<Doc>;
  /** Publishes a page of HTML that is named Sales. */
  publishHtml: (html: string) => Promise<Address>;
  /** Lets anyone with the link of a page view it. */
  share: (pageId: string) => Promise<void>;
}

const publishAs = (call: Call, page: { title: string; content: object }): Promise<Address> =>
  call(TOOL_SCHEMAS.pages_publish.result, ["pages_publish", { opId: randomUUID(), pageId: randomUUID(), baseVersion: 0, ...page }]);

export const agentOn = async (deployment: Deployment): Promise<Agent> => {
  const caller = await callerAt(deployment);
  const { call } = caller;
  return {
    publish: async (paragraphs = {}) => {
      const doc = docAt(caller, await publishAs(call, { title: "Plan", content: { kind: "type", typeId: "doc", typeVersion: 1 } }));
      await Object.entries(paragraphs).reduce((before, [id, text]) => before.then(() => doc.write(id, text)), Promise.resolve());
      return doc;
    },
    publishHtml: (html) => publishAs(call, { title: "Sales", content: { kind: "html", html: `<!doctype html>${html}`, csp: {} } }),
    share: async (pageId) => {
      await call(TOOL_SCHEMAS.pages_set_access.result, ["pages_set_access", { opId: randomUUID(), pageId, access: "link-read" }]);
    },
  };
};

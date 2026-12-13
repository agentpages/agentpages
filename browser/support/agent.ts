import { type Document, type Schema, type Thread, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { randomUUID } from "node:crypto";
import { agentAt, type Deployment } from "../../tests/support/agent.ts";

/** What a paragraph says. */
type Said = string | { text: string; link: string };

/** A document that an agent published. */
export interface Doc {
  pageId: string;
  url: string;
  /** Puts a top-level paragraph. Paragraphs are in the order of their ids. */
  write: (id: string, said: Said) => Promise<void>;
  /** Every block, by what it says: `paragraph: text`, and `paragraph: text < parent` for a nested one. */
  read: () => Promise<string[]>;
  documents: () => Promise<Document[]>;
  threads: () => Promise<Thread[]>;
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

const textOf = ({ data }: Document): string => [...JSON.stringify(data).matchAll(/"text":"(?<text>[^"]*)"/gu)].map(([, text]) => text).join("");

const outlineOf = (documents: Document[]): string[] => {
  const texts = new Map(documents.map((document) => [document.id, textOf(document)]));
  return documents.map(({ id, data }) => {
    const parent = texts.get(String(data.parent));
    return `${String(data.kind)}: ${String(texts.get(id))}${parent === undefined ? "" : ` < ${parent}`}`;
  });
};

const docAt = (call: Call, { pageId, url }: Pick<Doc, "pageId" | "url">): Doc => {
  const documents = async (): Promise<Document[]> =>
    (await call(TOOL_SCHEMAS.state_list.result, ["state_list", { pageId, scope: "page", collection: "blocks" }])).documents;
  return {
    pageId,
    url,
    documents,
    read: async () => outlineOf(await documents()).toSorted(),
    write: async (id, said) => {
      const data = { parent: null, index: id, kind: "paragraph", content: [typeof said === "string" ? { text: said } : said] };
      const ops = [{ op: "put", collection: "blocks", id, data }];
      await call(TOOL_SCHEMAS.state_commit.result, ["state_commit", { pageId, scope: "page", opId: randomUUID(), ops }]);
    },
    threads: async () => (await call(TOOL_SCHEMAS.comments_list.result, ["comments_list", { pageId }])).threads,
  };
};

/** Publishes documents as the agent of a deployment's user. */
export interface Agent {
  /** Publishes a document with these paragraphs, by their ids. */
  publish: (paragraphs?: Record<string, Said>) => Promise<Doc>;
  /** Publishes a page of this html, and resolves with its link. */
  publishHtml: (html: string) => Promise<string>;
}

const publishAs = (call: Call, content: object): Promise<Pick<Doc, "pageId" | "url">> =>
  call(TOOL_SCHEMAS.pages_publish.result, ["pages_publish", { opId: randomUUID(), pageId: randomUUID(), baseVersion: 0, title: "Plan", content }]);

export const agentOn = async (deployment: Deployment): Promise<Agent> => {
  const call = await callerAt(deployment);
  return {
    publish: async (paragraphs = {}) => {
      const doc = docAt(call, await publishAs(call, { kind: "type", typeId: "doc", typeVersion: 1 }));
      await Promise.all(Object.entries(paragraphs).map(([id, text]) => doc.write(id, text)));
      return doc;
    },
    publishHtml: async (html) => (await publishAs(call, { kind: "html", html: `<!doctype html>${html}`, csp: {} })).url,
  };
};

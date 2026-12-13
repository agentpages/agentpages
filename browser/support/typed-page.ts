import { type Op, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { randomUUID } from "node:crypto";
import { agentAt, type Deployment } from "../../tests/support/agent.ts";

/** A page of a type that an agent published. */
export interface TypedPage {
  pageId: string;
  url: string;
  commit: (ops: Op[]) => Promise<void>;
  putFile: (id: string, file: Photo) => Promise<void>;
  /** Lets everyone who has the link read the page, and resolves with the link. */
  share: () => Promise<string>;
  /** The picture an agent gets of the page, at the size that it has when the agent names none. */
  render: () => Promise<Buffer>;
}

export interface Photo {
  mimeType: string;
  blob: string;
}

type Client = Awaited<ReturnType<typeof agentAt>>;

const called = async (agent: Client, [name, input]: [string, Record<string, unknown>]): Promise<Awaited<ReturnType<Client["callTool"]>>> => {
  const answer = await agent.callTool({ name, arguments: input });
  const { isError = false, structuredContent } = answer;
  if (isError) throw new Error(`${name} failed: ${JSON.stringify(structuredContent)}`);
  return answer;
};

const SUNSET = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#1b2a49"/><stop offset="1" stop-color="#f2a65a"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/></svg>`;

/** A picture in place of a photo. */
export const PHOTO: Photo = { mimeType: "image/svg+xml", blob: Buffer.from(SUNSET).toString("base64") };

/** Publishes a page of a type, with nothing in it yet. */
export const publishTyped = async (deployment: Deployment, { typeId, title }: { typeId: string; title: string }): Promise<TypedPage> => {
  const agent = await agentAt(deployment);
  const pageId = randomUUID();
  const { structuredContent } = await called(agent, ["pages_publish", { opId: randomUUID(), pageId, baseVersion: 0, title, content: { kind: "type", typeId } }]);
  const published = validate(TOOL_SCHEMAS.pages_publish.result, structuredContent);
  if (!published.ok) throw new Error("The page was not published.");
  return {
    pageId,
    url: published.value.url,
    commit: async (ops) => {
      await called(agent, ["state_commit", { pageId, scope: "page", opId: randomUUID(), ops }]);
    },
    putFile: async (id, photo) => {
      await called(agent, ["files_put", { pageId, opId: randomUUID(), id, name: id, ...photo }]);
    },
    share: async () => {
      const shared = validate(TOOL_SCHEMAS.pages_set_access.result, (await called(agent, ["pages_set_access", { pageId, opId: randomUUID(), access: "link-read" }])).structuredContent);
      if (!shared.ok) throw new Error("The page was not shared.");
      return shared.value.url;
    },
    render: async () => {
      const { content } = await called(agent, ["pages_render", { pageId }]);
      return Buffer.from(content.flatMap((one) => (one.type === "image" ? [one.data] : [])).join(""), "base64");
    },
  };
};

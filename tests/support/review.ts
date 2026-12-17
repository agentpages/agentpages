import { type Answer, type Thread, TOOL_SCHEMAS } from "@agentpages/protocol";
import { httpLink } from "@agentpages/shell";
import * as Y from "yjs";
import { called, ORIGIN, type Server, sessionOf, started } from "./app.ts";
import { runsIn } from "@agentpages/prose";
import { type Body, bodyOf, updateBy } from "./body.ts";
import { docRead, NEW_DOCUMENT, writing } from "./documents.ts";
import { DOCUMENTS } from "./doc-world.ts";
import { isObject } from "./json.ts";
import { op, PAGE, resultOf } from "./store.ts";

/** A document that an agent wrote, and the person it works for, who opened it. */
export interface Reviewed {
  server: Server;
  url: string;
  /** A host operation of the person, on the document. */
  person: (operation: string, input: Record<string, unknown>) => Promise<Answer>;
  /** A tool of the agent. */
  agent: (name: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

/** What a tool answered, which must be an object. */
const objectOf = (answer: unknown): Record<string, unknown> => {
  if (!isObject(answer)) throw new Error(`Not an object: ${JSON.stringify(answer)}`);
  return answer;
};

/** A document that says this, which its owner opened in a browser. */
export const reviewed = async (markdown: string): Promise<Reviewed> => {
  const server = await started(DOCUMENTS);
  const { url } = resultOf(TOOL_SCHEMAS.pages_publish.result, { kind: "result", result: await called(server, NEW_DOCUMENT) });
  await called(server, writing(2, markdown));
  const fetch: typeof globalThis.fetch = (address, init) => {
    const request = new Request(address, init);
    request.headers.set("origin", ORIGIN);
    return server.app.fetch(request);
  };
  const link = httpLink({ fetch, origin: ORIGIN, session: await sessionOf(server), timeoutMs: 30_000, onReach: () => {}, onSignedOut: () => {} });
  return {
    server,
    url,
    person: (operation, input) => link.host({ operation, input: { url, ...input }, requestId: "request" }),
    agent: async (name, input) => objectOf(await called(server, [name, { pageId: PAGE, ...input }])),
  };
};

/** The code of a refusal, or what else the answer is. */
export const codeOf = (answer: Answer): string | undefined => (answer.kind === "failure" ? answer.failure.code : answer.kind);

/** The id of the suggestion an edit made, as its notices say. */
export const suggestionIn = (made: Record<string, unknown>): string => /suggestion (\w+)/u.exec(String(made.notices))?.[1] ?? "none";

/** The thread an answer holds. */
export const threadIn = (answer: Answer): Thread => resultOf(TOOL_SCHEMAS.comments_start.result, answer);

/** The threads an agent lists. */
export const listed = async ({ agent }: Reviewed, input: Record<string, unknown> = {}): Promise<{ threads: Thread[]; seq: number }> =>
  resultOf(TOOL_SCHEMAS.comments_list.result, { kind: "result", result: await agent("comments_list", input) });

/** The document as an agent reads it, without the lines of ids. */
export const markdownOf = async ({ server }: Reviewed): Promise<string> => {
  const { text } = objectOf(await called(server, docRead({ kind: "document" })));
  return String(text).split("\n").filter((line) => !line.startsWith("@")).join("\n");
};

/** The text of the document as the Store holds it. */
export const bodyIn = async ({ agent }: Reviewed): Promise<Body> =>
  bodyOf(resultOf(TOOL_SCHEMAS.state_get.result, { kind: "result", result: await agent("state_get", { scope: "page", collection: "body", id: "main" }) }).state);

/** What a person does to the text, merged as their browser would merge it. */
export const typedBy = async (reviewing: Reviewed, { opNumber, act }: { opNumber: number; act: (body: Body) => void }): Promise<void> => {
  const body = await bodyIn(reviewing);
  const update = updateBy(body, () => { act(body); });
  await reviewing.agent("state_commit", { scope: "page", opId: op(opNumber), ops: [{ op: "merge", collection: "body", id: "main", update }] });
};

/** The id Yjs gave a letter of a block, as an anchor names letters. After the last letter is the marker. */
export const letterIn = (body: Body, [block, offset]: [number, number]): string => {
  const { item } = Y.createRelativePositionFromTypeIndex(body, (runsIn(body)[block]?.start ?? 0) + offset);
  if (item === null) throw new Error("No letter is there.");
  return `${item.client.toString(36)}.${String(item.clock)}`;
};

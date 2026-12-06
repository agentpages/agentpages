import { type Answer, HOST_OPERATION_SCHEMAS, type Opened, validate } from "@agentpages/protocol";
import type { Store, Visitor } from "@agentpages/server";

interface OpenPage {
  url: string;
  visitor: Visitor;
  requestId: string;
}

/** What the Store answered, and what it opened when it did. */
interface Outcome {
  answer: Answer;
  opened: Opened | undefined;
}

export type Opening = (request: OpenPage) => Promise<Outcome>;

/** Opens the page a link names, for a viewer. */
export const openingIn =
  (store: Store): Opening =>
  async ({ url, visitor, requestId }) => {
    const answer = await store.host({ operation: "pages_open", input: { url }, principal: visitor, requestId });
    const { result }: { kind: string; result?: unknown } = answer;
    const opened = validate(HOST_OPERATION_SCHEMAS.pages_open.result, result);
    return { answer, opened: opened.ok ? opened.value : undefined };
  };

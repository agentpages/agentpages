import { type Answer, type CommentsListResult, HOST_OPERATION_SCHEMAS, type Thread, validate } from "@agentpages/protocol";
import { persist } from "../asking/persist.js";
import { problemOf } from "../asking/problem.js";
import type { Live } from "../asking/turns.js";
import type { ShellPorts } from "../types.js";

/** Every thread of the page, or why they could not be listed. */
export type ThreadList = { threads: Thread[] } | { problem: string };

const readPage = (answer: Answer): CommentsListResult | undefined => {
  const { result } = { result: undefined, ...answer };
  const read = validate(HOST_OPERATION_SCHEMAS.comments_list.result, result);
  return read.ok ? read.value : undefined;
};

/** Lists the threads, page after page. Nothing once the turn is over. */
export const listThreads = ({ link, url, id, wait }: ShellPorts, live: Live): Promise<ThreadList | undefined> => {
  const from = async (listed: Thread[], cursor: { cursor?: string }): Promise<ThreadList | undefined> => {
    const ask = (): Promise<Answer> => link.host({ operation: "comments_list", input: { url, ...cursor }, requestId: id() });
    const answer = await persist({ ask, live, wait });
    if (answer === undefined) return undefined;
    const page = readPage(answer);
    if (page === undefined) return { problem: problemOf(answer) };
    const threads = [...listed, ...page.threads];
    return page.nextCursor === undefined ? { threads } : from(threads, { cursor: page.nextCursor });
  };
  return from([], {});
};

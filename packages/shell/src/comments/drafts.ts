import type { HostOperationName } from "@agentpages/protocol";
import { problemOf } from "../asking/problem.js";
import type { Draft, Shell, ShellPorts, Target } from "../types.js";

const TOO_LATE = "It is not known whether this was sent. Look for it above, and send it again if it is missing.";

/** A change of the comments, under the id it was first sent with. */
interface Op {
  operation: HostOperationName;
  opId: string;
  firstSent: number;
}

interface Kept extends Draft {
  /** The change that failed last, until the viewer writes on. */
  op?: Op;
}

interface Submission {
  target: Target;
  operation: HostOperationName;
  input: object;
  /** The text to keep once it succeeded. */
  left: string;
}

export interface Drafts extends Pick<Shell, "write" | "send" | "resolve"> {
  get: (target: Target) => Draft;
}

const EMPTY: Kept = { text: "", sending: false };

const draftOf = ({ text, sending, problem }: Kept): Draft => ({ text, sending, ...(problem !== undefined && { problem }) });

const sending = (target: Target, body: string): Submission =>
  target === null
    ? { target, operation: "comments_start", input: { body }, left: "" }
    : { target, operation: "comments_reply", input: { threadId: target, body }, left: "" };

/** Whether the Store may have forgotten the change, so that sending it again could make it twice. */
const isForgotten = ({ firstSent }: Op, { now, capability }: ShellPorts): boolean =>
  now() - firstSent > capability.limits.opRetentionSeconds * 1000;

/** What the viewer writes and sends. `on.changed` follows every change of a draft, `on.sent` every success. */
export const createDrafts = (ports: ShellPorts, on: { changed: () => void; sent: () => void }): Drafts => {
  const { link, url, id } = ports;
  const drafts = new Map<Target, Kept>();
  const get = (target: Target): Kept => drafts.get(target) ?? EMPTY;
  const set = (target: Target, draft: Kept): void => {
    drafts.set(target, draft);
    on.changed();
  };
  const submit = async ({ target, operation, input, left }: Submission): Promise<void> => {
    const { text, op: failed } = get(target);
    const op = failed?.operation === operation ? failed : { operation, opId: id(), firstSent: ports.now() };
    if (isForgotten(op, ports)) {
      set(target, { text, sending: false, problem: TOO_LATE });
      return;
    }
    set(target, { text, sending: true });
    const answer = await link.host({ operation, input: { ...input, url, opId: op.opId }, requestId: id() });
    if (answer.kind === "result") {
      set(target, { text: left, sending: false });
      on.sent();
    } else set(target, { text, sending: false, problem: problemOf(answer), op });
  };
  return {
    get: (target) => draftOf(get(target)),
    write: (target, text) => {
      if (!get(target).sending) set(target, { text, sending: false });
    },
    send: (target) => {
      const { text, sending: busy } = get(target);
      if (!busy && text.trim() !== "") void submit(sending(target, text.trim()));
    },
    resolve: (threadId) => {
      const { text, sending: busy } = get(threadId);
      if (!busy) void submit({ target: threadId, operation: "comments_resolve", input: { threadId }, left: text });
    },
  };
};

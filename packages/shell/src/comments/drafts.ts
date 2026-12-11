import type { HostOperationName } from "@agentpages/protocol";
import { problemOf } from "../asking/problem.js";
import type { Draft, DraftTarget, Shell, ShellPorts } from "../types.js";
import { createOps } from "./ops.js";

const TOO_LATE = "It is not known whether this was sent. Look for it above, and send it again if it is missing.";

interface Submission {
  target: DraftTarget;
  operation: HostOperationName;
  input: object;
  /** The text to keep once it succeeded. */
  left: string;
}

export interface Drafts extends Pick<Shell, "write" | "send" | "resolve"> {
  get: (target: DraftTarget) => Draft;
}

const EMPTY: Draft = { text: "", sending: false };

const sending = (target: DraftTarget, body: string): Submission =>
  target === null
    ? { target, operation: "comments_start", input: { body }, left: "" }
    : { target, operation: "comments_reply", input: { threadId: target, body }, left: "" };

/** What the viewer writes and sends. `on.changed` follows every change of a draft, `on.sent` every success. */
export const createDrafts = (ports: ShellPorts, on: { changed: () => void; sent: () => void }): Drafts => {
  const { link, url, id } = ports;
  const drafts = new Map<DraftTarget, Draft>();
  const ops = createOps(ports);
  const get = (target: DraftTarget): Draft => drafts.get(target) ?? EMPTY;
  const set = (target: DraftTarget, draft: Draft): void => {
    drafts.set(target, draft);
    on.changed();
  };
  const submit = async ({ target, operation, input, left }: Submission): Promise<void> => {
    const { text } = get(target);
    const change = JSON.stringify([operation, input]);
    const opId = ops.take(change);
    if (opId === undefined) {
      set(target, { text, sending: false, problem: TOO_LATE });
      return;
    }
    set(target, { text, sending: true });
    const answer = await link.host({ operation, input: { ...input, url, opId }, requestId: id() });
    if (answer.kind === "result") {
      ops.succeeded(change);
      set(target, { text: left, sending: false });
      on.sent();
    } else set(target, { text, sending: false, problem: problemOf(answer) });
  };
  return {
    get,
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

import type { CommentsCompose, HostOperationName, Reaction } from "@agentpages/protocol";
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

export interface Drafts extends Pick<Shell, "write" | "send" | "resolve" | "reopen" | "react"> {
  get: (target: DraftTarget) => Draft;
}

export interface DraftsAround {
  changed: () => void;
  sent: () => void;
  /** The letters the comment that starts a thread is on, if the viewer chose some. */
  anchor: () => CommentsCompose | undefined;
}

const EMPTY: Draft = { text: "", sending: false };

const sendingTo = (toAgent: boolean): { to?: "agent" } => (toAgent ? { to: "agent" } : {});

const anchorOf = (chosen: CommentsCompose | undefined): Partial<CommentsCompose> =>
  chosen === undefined ? {} : { anchor: chosen.anchor, ...(chosen.tab !== undefined && { tab: chosen.tab }) };

const sending = (target: DraftTarget, { body, toAgent, chosen }: { body: string; toAgent: boolean; chosen: CommentsCompose | undefined }): Submission =>
  target === null
    ? { target, operation: "comments_start", input: { body, ...anchorOf(chosen), ...sendingTo(toAgent) }, left: "" }
    : { target, operation: "comments_reply", input: { threadId: target, body, ...sendingTo(toAgent) }, left: "" };

/** Sends what the viewer wrote, under the same `opId` until it succeeded. */
const submitting = (ports: ShellPorts, { get, set, sent }: { get: (target: DraftTarget) => Draft; set: (target: DraftTarget, draft: Draft) => void; sent: () => void }) => {
  const { link, url, id } = ports;
  const ops = createOps(ports);
  return async ({ target, operation, input, left }: Submission): Promise<void> => {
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
      sent();
    } else set(target, { text, sending: false, problem: problemOf(answer) });
  };
};

/** What the viewer writes and sends. `on.changed` follows every change of a draft, `on.sent` every success. */
export const createDrafts = (ports: ShellPorts, on: DraftsAround): Drafts => {
  const drafts = new Map<DraftTarget, Draft>();
  const get = (target: DraftTarget): Draft => drafts.get(target) ?? EMPTY;
  const set = (target: DraftTarget, draft: Draft): void => {
    drafts.set(target, draft);
    on.changed();
  };
  const submit = submitting(ports, { get, set, sent: on.sent });
  /** A change of a thread that keeps what the viewer is writing in it. */
  const changeThread = (threadId: string, [operation, input]: [HostOperationName, object]): void => {
    const { text, sending: busy } = get(threadId);
    if (!busy) void submit({ target: threadId, operation, input: { threadId, ...input }, left: text });
  };
  return {
    get,
    write: (target, text) => {
      if (!get(target).sending) set(target, { text, sending: false });
    },
    send: (target, toAgent = false) => {
      const { text, sending: busy } = get(target);
      if (!busy && text.trim() !== "") void submit(sending(target, { body: text.trim(), toAgent, chosen: on.anchor() }));
    },
    resolve: (threadId) => { changeThread(threadId, ["comments_resolve", {}]); },
    reopen: (threadId) => { changeThread(threadId, ["comments_reopen", {}]); },
    react: (threadId, reaction: { entryId: string; emoji: Reaction["emoji"] }) => { changeThread(threadId, ["comments_react", reaction]); },
  };
};

import type { Fault } from "@agentpages/client";
import type { Op } from "@agentpages/protocol";
import { editsBetween } from "../model/blocks.js";
import { refollow } from "./follow.js";
import { nextOps, type Outbox, refuse, review, unsavedOf } from "./outbox.js";
import { announce, type Run } from "./run.js";

/** The least time from an edit, or from a commit, to the next commit. */
const SAVE_MS = 300;

/** How often in a row a commit is made again on fresh blocks. */
const MAX_CONFLICTS = 5;

const isLockedOut = (fault: Fault): boolean =>
  fault.kind === "not-sent" || (fault.kind === "failure" && fault.failure.error === "Forbidden");

/** Whether reading the Store says what to do next: the commit was based on stale blocks, or may have been made. */
const needsReading = (fault: Fault): boolean => fault.kind !== "failure" || fault.failure.error === "Conflict";

/** Finds the op that the Store refuses: in half as many ops, until there is one. */
const narrow = (run: Run, ops: Op[]): void => {
  run.conflicts = 0;
  run.batch = Math.ceil(ops.length / 2);
  if (ops.length === 1) ops.forEach((op) => { refuse(run.refused, op); });
};

const fail = (run: Run, { fault, ops }: { fault: Fault; ops: Op[] }): void => {
  if (fault.kind === "failure") run.unlanded = undefined;
  if (isLockedOut(fault)) run.readOnly = true;
  else if (needsReading(fault) && run.conflicts < MAX_CONFLICTS) {
    run.conflicts += 1;
    run.ready = false;
    refollow(run, arm);
  } else narrow(run, ops);
};

const succeed = (run: Run): void => {
  run.batch = run.ports.limits.maxOpsPerCommit;
  run.conflicts = 0;
};

const send = async (run: Run, ops: Op[]): Promise<void> => {
  run.sending = true;
  run.unlanded = ops;
  const outcome = await run.ports.state.commit({ scope: "page", ops });
  run.sending = false;
  if (run.closed) return;
  if (outcome.ok) succeed(run);
  else fail(run, { fault: outcome.fault, ops });
  arm(run);
  announce(run);
};

/** Sends what the Store does not have, as one commit. Waits for the last commit to be answered and to come back. */
export const save = (run: Run): void => {
  if (!run.ready || run.sending || run.unlanded !== undefined) return;
  const unsaved = unsavedOf(editsBetween(run.base, run.editor.doc));
  const outbox: Outbox = { ...run, unsaved, limits: run.ports.limits };
  review(outbox);
  run.saved = unsaved.length === 0;
  const ops = nextOps(outbox);
  if (ops.length > 0) void send(run, ops);
};

/** Saves in a while, unless that is already going to happen. */
export const arm = (run: Run): void => {
  if (run.closed || run.readOnly) return;
  run.unarm ??= run.ports.timers.after(SAVE_MS, () => {
    run.unarm = undefined;
    save(run);
    announce(run);
  });
};

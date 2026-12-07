import type { Fault } from "@agentpages/client";
import type { Commit } from "@agentpages/protocol";
import { editsBetween } from "../model/blocks.js";
import { refollow } from "./follow.js";
import type { BlockChange } from "./merge.js";
import { nextChanges, opOf, type Outbox, refuse, review, unsavedOf } from "./outbox.js";
import { announce, type Run } from "./run.js";

/** The least time from an edit, or from a commit, to the next commit. */
const SAVE_MS = 300;

/** How often in a row a commit is made again on fresh blocks. */
const MAX_CONFLICTS = 5;

/** The errors that no other commit would be spared. */
const LOCKED_OUT: ReadonlySet<string> = new Set(["Forbidden", "NotFound", "Unauthenticated"]);

interface Failed {
  fault: Fault;
  changes: BlockChange[];
}

const isLockedOut = (fault: Fault): boolean =>
  fault.kind === "closed" || (fault.kind === "failure" && LOCKED_OUT.has(fault.failure.error));

/** Whether the commit was surely not made. */
const isUnmade = ({ kind }: Fault): boolean => kind === "failure" || kind === "not-sent";

/** Whether reading the Store says what to do next: the commit was based on stale blocks, or may have been made. */
const needsReading = (fault: Fault): boolean => fault.kind !== "failure" || fault.failure.error === "Conflict";

/** Finds the change that the Store refuses: in half as many, until there is one. */
const narrow = (run: Run, changes: BlockChange[]): void => {
  run.conflicts = 0;
  run.batch = Math.ceil(changes.length / 2);
  if (changes.length === 1) changes.forEach((change) => { refuse(run.refused, change); });
};

/** Waits until the follower next says whether it is current. */
const pause = (run: Run): void => {
  run.conflicts = 0;
  run.unlanded = new Set();
  run.resumeAt = run.syncs + 1;
};

const recover = (run: Run, { fault, changes }: Failed): void => {
  if (needsReading(fault) && run.conflicts < MAX_CONFLICTS) {
    run.conflicts += 1;
    run.ready = false;
    refollow(run, arm);
  } else if (fault.kind === "failure") narrow(run, changes);
  else pause(run);
};

const fail = (run: Run, failed: Failed): void => {
  const { fault } = failed;
  if (isUnmade(fault)) run.unlanded = new Set();
  if (isLockedOut(fault)) run.readOnly = true;
  else if (fault.kind !== "not-sent") recover(run, failed);
};

const succeed = (run: Run, { changes }: Commit): void => {
  run.accepted = new Map(changes.map(({ id, revision }) => [id, revision]));
  run.batch = run.ports.limits.maxOpsPerCommit;
  run.conflicts = 0;
};

const send = async (run: Run, changes: BlockChange[]): Promise<void> => {
  run.sending = true;
  run.accepted = new Map();
  run.unlanded = new Set(changes);
  const ops = changes.map((change) => opOf(change, run.documents));
  const outcome = await run.ports.state.commit({ scope: "page", ops });
  run.sending = false;
  if (run.closed) return;
  if (outcome.ok) succeed(run, outcome.value);
  else fail(run, { fault: outcome.fault, changes });
  arm(run);
  announce(run);
};

/** Sends what the Store does not have, as one commit. Waits for the last commit to be answered and to come back. */
export const save = (run: Run): void => {
  if (!run.ready || run.syncs < run.resumeAt || run.sending || run.unlanded.size > 0) return;
  const unsaved = unsavedOf(editsBetween(run.base, run.editor.doc));
  const outbox: Outbox = { ...run, unsaved, limits: run.ports.limits };
  review(outbox);
  run.saved = unsaved.length === 0;
  const changes = nextChanges(outbox);
  if (changes.length > 0) void send(run, changes);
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

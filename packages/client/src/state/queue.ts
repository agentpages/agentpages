import type { Cancel, Commit, Committed, Limits, StateCommitParams } from "@agentpages/protocol";
import type { CallPage } from "../page/call.js";
import type { Requests } from "../requests/ask.js";
import { CLOSED, isRetryable, NOT_SENT, succeeded } from "../requests/outcomes.js";
import type { CallResult } from "../requests/types.js";
import type { State } from "./types.js";

export interface Queueing {
  requests: Requests;
  limits: Limits;
  call: CallPage;
  /** Takes each commit the Store accepted. */
  committed: (committed: Committed) => void;
}

type Listen = Parameters<State["watchUnsent"]>[0];

export interface CommitQueue {
  add: (params: StateCommitParams) => Promise<CallResult<Commit>>;
  watch: (listen: Listen) => Cancel;
}

interface Waiting {
  params: StateCommitParams;
  /** Set when the commit is first sent (REL-5). */
  expiresAt?: number;
  settle: (outcome: CallResult<Commit>) => void;
}

interface Line extends Queueing {
  waiting: Waiting[];
  sending: boolean;
  /** Whether no attempt went unanswered since the last commit left. */
  answered: boolean;
  watchers: Set<Listen>;
}

const announce = (line: Line): void => {
  line.watchers.forEach((listen) => {
    line.call(() => {
      listen(line.waiting.length, line.answered);
    });
  });
};

/** Commits that leave the front of the line: the first with its outcome, and those behind it as `not-sent` (REL-20, REL-34). A view that is taken down leaves none behind. */
interface Leaving {
  left: Waiting[];
  outcome: CallResult<Commit>;
}

const leave = (line: Line, { left, outcome }: Leaving): void => {
  line.waiting = line.waiting.slice(left.length);
  line.answered = true;
  left.forEach((waiting, place) => {
    waiting.settle(place === 0 || outcome === CLOSED ? outcome : NOT_SENT);
  });
  announce(line);
};

/** Sends the first commit once through its attempts. One whose attempts run out stays first until the next `syncIntervalMs` (REL-19). */
const send = async (line: Line, first: Waiting): Promise<void> => {
  first.expiresAt ??= line.requests.deadline();
  const { params, expiresAt } = first;
  const unanswered = (): void => {
    line.answered = false;
    announce(line);
  };
  const outcome = await line.requests.ask({ method: "agentpages/state/commit", params, expiresAt, unanswered });
  if (outcome.ok) {
    leave(line, { left: [first], outcome: succeeded(outcome.value.commit) });
    line.committed({ scope: params.scope, commit: outcome.value.commit });
  } else if (isRetryable(outcome.fault)) await line.requests.pause(line.limits.syncIntervalMs);
  else leave(line, { left: line.waiting, outcome });
};

/** Sends the commits one at a time, in order (REL-18). */
const drain = async (line: Line): Promise<void> => {
  const [first] = line.waiting;
  line.sending = first !== undefined;
  if (first === undefined) return;
  await send(line, first);
  await drain(line);
};

export const createQueue = (queueing: Queueing): CommitQueue => {
  const line: Line = { ...queueing, waiting: [], sending: false, answered: true, watchers: new Set() };
  return {
    add: (params) =>
      new Promise((settle) => {
        line.waiting.push({ params, settle });
        if (!line.sending) void drain(line);
        announce(line);
      }),
    watch: (listen) => {
      line.watchers.add(listen);
      line.call(() => {
        listen(line.waiting.length, line.answered);
      });
      return () => {
        line.watchers.delete(listen);
      };
    },
  };
};

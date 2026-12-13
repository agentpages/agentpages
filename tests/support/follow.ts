import type { Follower, Following } from "@agentpages/client";
import type { HostCapability } from "@agentpages/protocol";
import { type Bench, COMMITS, COMMITTED, doc, LIST, type WithState, withState } from "./client.ts";

/** What a follower is told of commits without changes it follows. */
export const applied = (...seqs: number[]): unknown[] => seqs.map((seq) => ["apply", seq, []]);

const nameOf = ({ collection, id, revision }: { collection: string; id: string; revision: number }): string =>
  `${collection}/${id}@${String(revision)}`;

export interface Recorder {
  follower: Follower;
  told: unknown[];
}

/** A follower that keeps what it is told, in order. With `failing`, each callback then throws an error named after what it was told. */
export const recorder = (failing = false): Recorder => {
  const told: unknown[] = [];
  const tell = (heard: unknown[]): void => {
    told.push(heard);
    if (failing) throw new Error(JSON.stringify(heard));
  };
  return {
    told,
    follower: {
      reset: (documents) => {
        tell(["reset", documents.map(nameOf)]);
      },
      apply: (commit, isOwn) => {
        tell(["apply", commit.seq, commit.changes.map(nameOf), ...(isOwn ? ["own"] : [])]);
      },
      current: (current) => {
        tell(["current", current]);
      },
    },
  };
};

/** The errors a failing recorder threw for what it was told. */
export const thrownFor = (told: unknown[]): Error[] => told.map((heard) => new Error(JSON.stringify(heard)));

export const TASKS: Following = { scope: "page", collections: ["tasks"] };

export interface Followed extends WithState {
  told: unknown[];
  stop: () => void;
}

/** A view that began to follow `tasks`: its first list is not answered yet. */
export const following = async ({ follower, told }: Recorder = recorder(), capability?: HostCapability): Promise<Followed> => {
  const made = await withState(capability);
  return { ...made, told, stop: made.state.follow(TASKS, follower) };
};

/** A view that follows `tasks`: it listed document `a` at revision 1 and `seq` 5, and its first `commits` found nothing new. */
export const followed = async (capability?: HostCapability): Promise<Followed> => {
  const made = await following(recorder(), capability);
  const { told } = made;
  await made.host.answer(LIST, { documents: [doc("a", 1)], seq: 5 });
  await made.host.answer(COMMITS, { commits: [], seq: 5 });
  await made.host.unread();
  told.length = 0;
  return made;
};

/** Sends the view an `agentpages/state/committed` notification. */
export const committed = ({ host }: Bench, params: unknown): Promise<void> =>
  host.send({ jsonrpc: "2.0", method: COMMITTED, params });

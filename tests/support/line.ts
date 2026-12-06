import type { Answer, Port } from "@agentpages/protocol";
import { settle } from "./host.ts";

/** The way to a Store, which answers one request at a time, in the order they came: a play goes the same way every time. */
export interface Line {
  ask: (request: () => Promise<Answer>) => Promise<Answer>;
  /** Resolves once nothing is being asked or on its way. */
  quiet: () => Promise<void>;
}

export const createLine = (): Line => {
  let asked = 0;
  let last: Promise<unknown> = Promise.resolve();
  const quiet = async (): Promise<void> => {
    await settle();
    if (asked > 0) await quiet();
  };
  return {
    quiet,
    ask: async (request) => {
      asked += 1;
      const answer = last.then(request);
      last = answer;
      await answer;
      asked -= 1;
      return answer;
    },
  };
};

type Receive = (data: unknown) => void;

const portOf = ({ heard, sent }: { heard: Set<Receive>; sent: Set<Receive> }): Port => ({
  post: (message) => {
    const copy: unknown = structuredClone(message);
    queueMicrotask(() => {
      sent.forEach((receive) => { receive(copy); });
    });
  },
  listen: (receive) => {
    heard.add(receive);
    return () => {
      heard.delete(receive);
    };
  },
});

/** The two ends of a channel on which nothing is ever late. */
export const wire = (): [Port, Port] => {
  const [near, far] = [new Set<Receive>(), new Set<Receive>()];
  return [portOf({ heard: near, sent: far }), portOf({ heard: far, sent: near })];
};

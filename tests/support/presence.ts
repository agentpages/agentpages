import { type Answer, type Heads, type HeadsResult, type Here, HOST_OPERATION_SCHEMAS, type JsonObject, type PresenceLimits } from "@agentpages/protocol";
import type { Visitor } from "@agentpages/server";
import { until } from "./sockets.ts";
import { ANYONE, LONGEST, VIEWER } from "./holds.ts";
import { ADVERTISED, HOST_REQUEST, resultOf, sharedPage, uuid, type World, type WorldOptions } from "./store.ts";

export const PRESENCE: PresenceLimits = { maxDataBytes: 1024, maxViews: 100 };

export const CAPABILITY = { ...ADVERTISED, presence: PRESENCE };

/** How long a view is there after its last request. */
export const LEAVING_MS = 5000;

/** The timers of a request that is held, beside that of the view staying: its end, its pace, and how long others may see it. */
const HOLD_TIMERS = 4;

/** The least time a request is held for presence alone. */
export const LEAST_MS = 50;

const resultIn = (answer: Answer): HeadsResult => resultOf(HOST_OPERATION_SCHEMAS.pages_heads.result, answer);

/** What a Store told a host of the others. */
export const hereIn = (answer: Answer): Here => {
  const { here } = resultIn(answer);
  if (here === undefined) throw new Error("The Store told of nobody.");
  return here;
};

export const headsOf = (answer: Answer): Heads => {
  const { here: _here, ...heads } = resultIn(answer);
  return heads;
};

interface Waiting {
  answer: Promise<Answer>;
  isAnswered: () => boolean;
}

/** A view of `PAGE` that a host shows a viewer. */
export interface OpenView {
  viewId: string;
  set: (data: JsonObject) => Promise<Answer>;
  look: () => Promise<Answer>;
  /** Lets the Store hold a request for news. Resolves once it does. */
  wait: (signal?: AbortSignal) => Promise<Waiting>;
}

export interface Meeting {
  target: World;
  url: string;
  bob: OpenView;
  carol: OpenView;
}

/** The view `viewNumber` of the page at `url`, shown to `principal`. */
export const openView = ({ target, url }: Pick<Meeting, "target" | "url">, [viewNumber, principal]: [number, Visitor]): OpenView => {
  const viewId = uuid(700 + viewNumber);
  const ask = (input: object, signal?: AbortSignal): Promise<Answer> =>
    target.host({ operation: "pages_heads", input: { url, ...input }, principal, requestId: HOST_REQUEST, ...(signal && { signal }) });
  const look = (): Promise<Answer> => ask({ here: { viewId } });
  return {
    viewId,
    look,
    set: (data) => target.host({ operation: "presence_set", input: { url, viewId, data }, principal, requestId: HOST_REQUEST }),
    wait: async (signal) => {
      const first = await look();
      const before = target.timers.waiting();
      const state = { isAnswered: false };
      const answer = ask({ after: headsOf(first), waitMs: LONGEST, here: { viewId, mark: hereIn(first).mark } }, signal).finally(() => {
        state.isAnswered = true;
      });
      await until(() => target.timers.waiting() >= before + HOLD_TIMERS);
      return { answer, isAnswered: () => state.isAnswered };
    },
  };
};

/** A Store with presence, and two views of a shared page: bob's, and that of somebody who is not signed in. */
export const meeting = async (options: WorldOptions = {}): Promise<Meeting> => {
  const { target, url } = await sharedPage({ ...options, config: { capability: CAPABILITY, holds: { perPage: 10, total: 10 }, ...options.config } });
  const [bob, carol] = [openView({ target, url }, [1, VIEWER]), openView({ target, url }, [2, ANYONE])];
  return { target, url, bob, carol };
};

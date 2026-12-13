import { connect } from "@agentpages/client";
import { serve } from "@agentpages/host";
import { type Capability, PROTOCOL_VERSION } from "@agentpages/protocol";
import { counter, manualTimers, ROOM } from "./bridge.ts";
import { VIEWER } from "./holds.ts";
import { settle } from "./host.ts";
import { wire } from "./line.ts";
import { ADVERTISED, inTurn, sharedPage, uuid, type World } from "./store.ts";

/** So long that no view of a test asks again by itself. */
const NEVER_MS = 1e9;

const CAPABILITY: Omit<Capability, "version"> = { ...ADVERTISED, limits: { ...ADVERTISED.limits, syncIntervalMs: NEVER_MS } };

export interface Tab {
  target: World;
  /** What the view of the tasks of the page was told: `reset` with every id of a list, and `apply` with those of a commit. */
  told: [string, ...string[]][];
  show: (isVisible: boolean) => Promise<void>;
}

/** Lets everything that can go on without the time go on. */
export const rest = async (): Promise<void> => {
  await inTurn(Array.from({ length: 20 }), settle);
};

/** A page of a real Store in a tab of a browser, whose view follows the tasks and never asks by itself whether it is current. */
export const openTab = async (isVisible: boolean): Promise<Tab> => {
  const { target, url } = await sharedPage({ config: { capability: CAPABILITY } });
  const [near, far] = wire();
  const [timers, opIds, random] = [manualTimers(), counter(), (): number => 0.5];
  const seen = { isVisible, changed: (): void => {} };
  const sight = {
    isVisible: () => seen.isVisible,
    watch: (changed: () => void) => {
      seen.changed = changed;
      return () => {};
    },
  };
  const link = {
    host: (request: object, signal?: AbortSignal) => target.host(Object.assign({ operation: "", input: {}, requestId: "" }, request, { principal: VIEWER }, signal && { signal })),
    view: (request: object) => target.view(Object.assign({ method: "", params: {}, url, requestId: "" }, request, { principal: VIEWER })),
  };
  const serving = { url, version: 1, capability: { version: PROTOCOL_VERSION, ...CAPABILITY }, access: "write", link, on: () => {} } as const;
  serve(serving, { port: far, timers, now: timers.now, sight, places: ROOM, random, id: counter("host-") });
  const { state } = await connect({ timers, random, clock: { now: timers.now }, port: near, opId: () => uuid(5000 + opIds()), report: () => {} });
  const told: Tab["told"] = [];
  state?.follow({ scope: "page", collections: ["tasks"] }, {
    reset: (documents) => void told.push(["reset", ...documents.map(({ id }) => id)]),
    apply: ({ changes }) => void told.push(["apply", ...changes.map(({ id }) => id)]),
    current: () => {},
  });
  await rest();
  timers.advance(1000);
  await rest();
  return {
    target,
    told,
    show: async (now) => {
      seen.isVisible = now;
      seen.changed();
      await rest();
      timers.advance(1000);
      await rest();
    },
  };
};

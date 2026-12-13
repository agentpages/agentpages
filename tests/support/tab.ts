import { connect } from "@agentpages/client";
import { serve, type Serving } from "@agentpages/host";
import { type Capability, type HostRequest, PROTOCOL_VERSION } from "@agentpages/protocol";
import { expect } from "vitest";
import { counter, manualTimers, ROOM } from "./bridge.ts";
import { VIEWER } from "./holds.ts";
import { wire } from "./line.ts";
import { ADVERTISED, sharedPage, uuid, type World } from "./store.ts";

/** So long that no view of a test asks again by itself. */
const NEVER_MS = 1e9;

const CAPABILITY: Omit<Capability, "version"> = { ...ADVERTISED, limits: { ...ADVERTISED.limits, syncIntervalMs: NEVER_MS } };

export interface Tab {
  target: World;
  /** What the view of the tasks of the page was told: `reset` with every id of a list, and `apply` with those of a commit. */
  told: [string, ...string[]][];
  show: (isVisible: boolean) => void;
}

interface Linked {
  link: Serving["link"];
  /** What the host asked for the viewer, oldest first. */
  asked: HostRequest[];
}

/** The way of a host to the Store, for a viewer who is signed in. */
const linkTo = (target: World): Linked => {
  const asked: HostRequest[] = [];
  return {
    asked,
    link: {
      host: (request, signal) => {
        asked.push(request);
        return target.host({ ...request, principal: VIEWER, ...(signal && { signal }) });
      },
      view: (request) => target.view({ ...request, principal: VIEWER }),
    },
  };
};

/**
 * A page of a real Store, however long it takes to answer, in a tab of a browser, whose view follows the tasks and never
 * asks by itself whether it is current. Resolves once the view is current and, when it is seen, its host lets the Store wait.
 */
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
  const { link, asked } = linkTo(target);
  const serving = { url, viewId: uuid(700), version: 1, capability: { version: PROTOCOL_VERSION, ...CAPABILITY }, access: "write", link, on: () => {} } as const;
  serve(serving, { port: far, timers, now: timers.now, sight, places: ROOM, random, id: counter("host-") });
  const { state } = await connect({ timers, random, clock: { now: timers.now }, port: near, opId: () => uuid(5000 + opIds()), report: () => {} });
  const told: Tab["told"] = [];
  const reached = { isCurrent: false };
  state?.follow({ scope: "page", collections: ["tasks"] }, {
    reset: (documents) => void told.push(["reset", ...documents.map(({ id }) => id)]),
    apply: ({ changes }) => void told.push(["apply", ...changes.map(({ id }) => id)]),
    current: (isCurrent) => {
      reached.isCurrent = isCurrent;
    },
  });
  await expect.poll(() => reached.isCurrent).toBe(true);
  await expect.poll(() => {
    timers.advance(1000);
    return JSON.stringify(asked).includes("waitMs");
  }).toBe(isVisible);
  return {
    target,
    told,
    show: (now) => {
      seen.isVisible = now;
      seen.changed();
    },
  };
};

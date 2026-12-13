import type { Sight } from "@agentpages/host";
import type { Answer, Capability } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { CAPABILITY, commits, COUNTED, failed, gate, heads, initialize, LINK, settle, subject, type Subject, tick } from "./support/host.ts";

const WAIT_MS = CAPABILITY.limits.maxWaitMs;

const AT = { version: 3, seq: 0, comments: 2 };

/** What a host sends for the heads, the first time and then with the heads it has. */
const FIRST = { url: LINK };
const after = (changed: Partial<typeof AT> & { viewerSeq?: number } = {}): object => ({ url: LINK, after: { ...AT, ...changed }, waitMs: WAIT_MS });

const inputs = ({ hosts }: Subject): unknown[] => hosts.map(({ input }) => input);

interface Held {
  served: Subject;
  answer: (value: Answer) => Promise<void>;
}

/** A host with its first heads, whose next request the Store holds. */
const holding = async (serving: Parameters<typeof subject>[0] = {}): Promise<Held> => {
  const served = subject(serving);
  await initialize(served.view);
  const slow = gate<Answer>();
  served.store.heads = slow.promise;
  await tick(served, 0);
  return {
    served,
    answer: async (value) => {
      slow.open(value);
      await settle();
    },
  };
};

/** How many milliseconds later the host asks again. */
const asksAfter = (served: Subject, ms = 0): number => {
  const { length } = served.hosts;
  served.timers.advance(0);
  if (served.hosts.length > length) return ms;
  served.timers.advance(50);
  return served.hosts.length > length ? ms + 50 : asksAfter(served, ms + 50);
};

test("[HOST-18] a host asks for the heads at once, and at once again with those it got and maxWaitMs", async () => {
  const { served } = await holding();
  expect(served.hosts).toStrictEqual([
    { operation: "pages_heads", input: FIRST, requestId: "host-1" },
    { operation: "pages_heads", input: after(), requestId: "host-3" },
  ]);
});

test("[HOST-18] a host asks again at once after new heads, and never two at once", async () => {
  const { served, answer } = await holding();
  await tick(served, 5000);
  expect(served.hosts).toHaveLength(2);
  await answer(heads({ comments: 3 }));
  expect(asksAfter(served)).toBe(0);
  expect(inputs(served)).toStrictEqual([FIRST, after(), after({ comments: 3 })]);
});

test("[HOST-20] a host without a place asks without waiting, once a second however often the heads are new", async () => {
  const { served, answer } = await holding({ places: (run) => run(false) });
  await answer(heads({ comments: 3 }));
  const first = asksAfter(served);
  await settle();
  served.store.heads = heads({ comments: 4 });
  const others = [asksAfter(served)];
  await settle();
  expect([first, ...others, asksAfter(served)]).toStrictEqual([1000, 1000, 1000]);
  expect(inputs(served)).toStrictEqual(served.hosts.map(() => FIRST));
});

test("[HOST-20] a host gives its place back with each answer", async () => {
  const given: string[] = [];
  const { answer } = await holding({
    places: (run) => run(true).finally(() => { given.push("back"); }),
  });
  const before = [...given];
  await answer(heads());
  expect([before, given]).toStrictEqual([[], ["back"]]);
});

test.each([
  ["at once", 0, 1000],
  ["after 600 ms", 600, 400],
  ["after a second", 1000, 0],
  ["after longer", 5000, 0],
])("[HOST-18] a host whose request ends %s with the heads it had asks again once a second has passed", async (_name, ...[heldMs, restMs]) => {
  const { served, answer } = await holding();
  await tick(served, heldMs);
  await answer(heads());
  expect(asksAfter(served)).toBe(restMs);
  expect(inputs(served)).toStrictEqual([FIRST, after(), after()]);
});

test.each([{ seq: 1 }, { viewerSeq: 1 }, { comments: 3 }])("[HOST-18] a host that is told at once of %j asks again at once", async (changed) => {
  const { served, answer } = await holding({ first: heads({ viewerSeq: 0 }) });
  served.store.view = () => commits(1);
  await answer(heads({ viewerSeq: 0, ...changed }));
  expect(asksAfter(served)).toBe(0);
  expect(inputs(served).at(-1)).toStrictEqual(after({ viewerSeq: 0, ...changed }));
});

test("[HOST-18] a host that lacks the commits of one scope alone asks without waiting", async () => {
  const { served, answer } = await holding({ first: heads({ viewerSeq: 0 }) });
  served.store.view = () => failed("Unavailable");
  await answer(heads({ viewerSeq: 0, seq: 1 }));
  expect(asksAfter(served)).toBe(1000);
  expect(inputs(served).at(-1)).toStrictEqual(FIRST);
});

test("[HOST-18] a host that could not send every commit asks without waiting, no more than once a second, until it has", async () => {
  const { served, answer } = await holding();
  served.store.view = () => failed("Unavailable");
  served.store.heads = heads({ seq: 1 });
  await answer(heads({ seq: 1 }));
  expect(asksAfter(served)).toBe(1000);
  await settle();
  served.store.view = () => commits(1);
  expect(asksAfter(served)).toBe(1000);
  await settle();
  asksAfter(served);
  expect(inputs(served)).toStrictEqual([FIRST, after(), FIRST, FIRST, after({ seq: 1 })]);
});

test("[HOST-18] a host whose request gave no heads asks without waiting, so that it learns at once when the Store answers again", async () => {
  const { served, answer } = await holding();
  served.store.heads = failed("Unavailable");
  await answer(failed("Unavailable"));
  expect(asksAfter(served)).toBe(1000);
  await settle();
  served.store.heads = heads();
  asksAfter(served);
  await settle();
  asksAfter(served);
  expect(inputs(served)).toStrictEqual([FIRST, after(), FIRST, FIRST, after()]);
});

test("[HOST-18] a host whose view is not initialized yet asks without waiting while there are commits to send", async () => {
  const served = subject();
  await settle();
  served.store.heads = heads({ seq: 1 });
  await tick(served, 0);
  await tick(served);
  expect(inputs(served)).toStrictEqual([FIRST, after(), FIRST]);
});

const NOT_LIVE: Capability = { ...CAPABILITY, state: { maxDocumentBytes: 1024, maxOpsPerCommit: 10, maxUpdateBytes: 256, maxLiveBytes: 4096, liveChanges: false, models: [] } };

test.each([
  ["liveChanges is false", NOT_LIVE],
  ["there is no state", { version: CAPABILITY.version, limits: CAPABILITY.limits }],
])("[HOST-18] a host lets the Store wait although it sends no commits when %s", async (_name, capability) => {
  const { served, answer } = await holding({ capability });
  await answer(heads({ seq: 1 }));
  asksAfter(served);
  expect(inputs(served)).toStrictEqual([FIRST, after(), after({ seq: 1 })]);
});

interface Looked {
  sight: Sight;
  show: (isVisible: boolean) => void;
  watching: () => number;
}

const looking = (isVisible: boolean): Looked => {
  const state = { isVisible };
  const watchers = new Set<() => void>();
  const watch: Sight["watch"] = (changed) => {
    watchers.add(changed);
    return () => {
      watchers.delete(changed);
    };
  };
  const show: Looked["show"] = (visible) => {
    state.isVisible = visible;
    watchers.forEach((watcher) => { watcher(); });
  };
  return { sight: { isVisible: () => state.isVisible, watch }, show, watching: () => watchers.size };
};

test("[HOST-19] a host that no one sees asks nothing, and asks at once when it is shown", async () => {
  const { sight, show } = looking(false);
  const served = subject({ sight });
  await tick(served, 60_000);
  expect(served.hosts).toStrictEqual([]);
  show(true);
  expect(inputs(served)).toStrictEqual([FIRST]);
});

test("[HOST-19] a host that is hidden gives its request up, and nothing comes of the answer", async () => {
  const { sight, show } = looking(true);
  const { served, answer } = await holding({ sight });
  expect(served.signals.map((signal) => signal?.aborted)).toStrictEqual([false, false]);
  show(false);
  expect(served.signals[1]?.aborted).toBe(true);
  await answer(heads({ comments: 9 }));
  await tick(served, 60_000);
  expect([served.events, served.hosts.length, served.timers.waiting()]).toStrictEqual([[COUNTED, { kind: "unresponsive" }], 2, 0]);
});

test("[HOST-19] a host that is hidden between two requests sends no other", async () => {
  const { sight, show } = looking(true);
  const { served, answer } = await holding({ sight });
  await answer(heads());
  show(false);
  await tick(served, 60_000);
  expect(served.hosts).toHaveLength(2);
});

test("[HOST-19] a host that is shown again goes on from the commits it sent", async () => {
  const { sight, show } = looking(true);
  const { served } = await holding({ sight });
  show(false);
  served.store.heads = heads({ seq: 3 });
  served.store.view = () => commits(1, 2, 3);
  show(true);
  await settle();
  expect(inputs(served).slice(2)).toStrictEqual([after()]);
  expect(served.views.map(({ params }) => params)).toStrictEqual([{ scope: "page", since: 0 }]);
  expect([await served.view.next(), await served.view.next(), await served.view.next()]).toMatchObject([1, 2, 3].map((seq) => ({ params: { commit: { seq } } })));
});

test("[HOST-19] a host that is hidden while it fetches commits sends them once it is shown", async () => {
  const { sight, show } = looking(true);
  const { served, answer } = await holding({ sight });
  const slow = gate<Answer>();
  served.store.view = () => slow.promise;
  await answer(heads({ seq: 1 }));
  show(false);
  slow.open(commits(1));
  await settle();
  served.store.heads = heads({ seq: 1 });
  served.store.view = () => commits(1);
  show(true);
  await settle();
  expect(inputs(served).slice(2)).toStrictEqual([FIRST]);
  expect(served.views).toHaveLength(2);
  expect(await served.view.next()).toMatchObject({ params: { commit: { seq: 1 } } });
});

test.each([
  ["closed", ({ mounted }: Subject): Promise<void> => mounted.close()],
  ["told that the page is gone", async (served: Subject): Promise<void> => {
    served.store.heads = failed("NotFound");
    await tick(served);
  }],
])("[REL-17] a host that is %s no longer looks whether it is seen", async (_name, end) => {
  const { sight, show, watching } = looking(true);
  const served = subject({ sight });
  await settle();
  expect(watching()).toBe(1);
  await end(served);
  const { length } = served.hosts;
  expect(watching()).toBe(0);
  show(true);
  expect(served.hosts).toHaveLength(length);
});

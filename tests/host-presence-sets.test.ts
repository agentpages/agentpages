import { type Answer, failure, type JsonObject } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { type Attended, attended, BESIDE, CAROL, here, inputsOf, OTHERS, PRESENT, setsOf, show } from "./support/attended.ts";
import { CAPABILITY, DONE, failed, gate, initialize, LINK, looking, settle, SHOWN, subject, type Subject, tick, VIEW_ID } from "./support/host.ts";
import { PRESENCE } from "./support/presence.ts";
import { inTurn } from "./support/store.ts";

const SYNC_MS = CAPABILITY.limits.syncIntervalMs;

test("[HOST-24] a set goes at once, beside the request the Store holds", async () => {
  const { served } = await attended();
  await show(served, { at: 1 });

  expect(inputsOf(served, "presence_set")).toStrictEqual([{ url: LINK, viewId: VIEW_ID, data: { at: 1 } }]);
  expect(served.signals[1]?.aborted).toBe(false);
});

test("[HOST-24] a host sends one set at a time, and then only the newest", async () => {
  const { served, news } = await attended();
  await news(BESIDE);
  const slow = gate<Answer>();
  served.store.set = slow.promise;
  await show(served, { at: 1 });
  await show(served, { at: 2 });
  await show(served, { at: 3 });
  await tick(served, 500);
  const before = setsOf(served);
  slow.open({ kind: "result", result: {} });
  await settle();

  expect([before, setsOf(served)]).toStrictEqual([[{ at: 1 }], [{ at: 1 }, { at: 3 }]]);
});

/** How many sets a host sends in `ms`, when its view shows something new every millisecond. */
const setsIn = async (served: Subject, ms: number): Promise<number> => {
  const before = setsOf(served).length;
  await Array.from({ length: ms }, (_, at) => at).reduce(async (earlier, at) => {
    await earlier;
    await show(served, { at });
    await tick(served, 1);
  }, Promise.resolve());
  return setsOf(served).length - before;
};

test.each<[string, { told: Answer; count: number }]>([
  ["nextMs while others are here", { told: BESIDE, count: 6 }],
  ["a second while nobody is", { told: here({ mark: "a.1" }), count: 1 }],
  ["nextMs when that is more", { told: here({ mark: "a.1", nextMs: 3000 }), count: 1 }],
])("[HOST-24] a view that shows something new every millisecond has its host send no faster than %s", async (_name, { told, count }) => {
  const { served, news } = await attended();
  await news(told);

  expect(await setsIn(served, 299)).toBe(count);
});

test("[HOST-24] nextMs of more than a second holds while nobody else is here", async () => {
  const { served, news } = await attended();
  await news(here({ mark: "a.1", nextMs: 3000 }));
  await show(served, { at: 1 });
  await show(served, { at: 2 });
  await tick(served, 2999);
  const before = setsOf(served).length;
  await tick(served, 1);

  expect([before, setsOf(served).length]).toStrictEqual([1, 2]);
});

test("[HOST-24] what waits while nobody is here goes as soon as somebody comes", async () => {
  const { served, news } = await attended();
  await show(served, { at: 1 });
  await tick(served, 100);
  await show(served, { at: 2 });
  const alone = setsOf(served);
  await news(BESIDE);

  expect([alone, setsOf(served)]).toStrictEqual([[{ at: 1 }], [{ at: 1 }, { at: 2 }]]);
});

test("[HOST-24] a host sends the newest again when the Store does not have it, and nothing when its view set nothing", async () => {
  const { served, news } = await attended();
  await news(here({ isSet: false }));
  const none = setsOf(served);
  await show(served, { at: 1 });
  await tick(served);
  await news(here({ isSet: false }));

  expect([none, setsOf(served)]).toStrictEqual([[], [{ at: 1 }, { at: 1 }]]);
});

test("[HOST-24] what the Store has is not sent again, and leaves no timer behind", async () => {
  const { served, news } = await attended();
  const timers = served.timers.waiting();
  await show(served, { at: 1 });
  const after = served.timers.waiting();
  await news(here({ mark: "a.1" }));
  await tick(served, 5000);

  expect([after, setsOf(served).length]).toStrictEqual([timers, 1]);
});

test("[HOST-24] a host sends no set while the Store gives no heads, and the newest once it does", async () => {
  const { served, news } = await attended();
  await news(failed("Unavailable"));
  await show(served, { at: 1 });
  await show(served, { at: 2 });
  await tick(served);
  const before = setsOf(served);
  await news(here());

  expect([before, setsOf(served)]).toStrictEqual([[], [{ at: 2 }]]);
});

test("[PRESENCE-7] a set that is too large goes nowhere, and leaves what the view showed before", async () => {
  const { served, news } = await attended();
  await show(served, { at: 1 });
  await show(served, { text: "a".repeat(PRESENCE.maxDataBytes) });
  await tick(served);
  await news(here({ isSet: false }));

  expect(setsOf(served)).toStrictEqual([{ at: 1 }, { at: 1 }]);
});

test("[PRESENCE-1] what is no set, or comes before the view is initialized, goes nowhere", async () => {
  const served = subject({ capability: PRESENT, first: here() });
  await settle();
  await show(served, { early: true });
  await initialize(served.view);
  await show(served, [1]);
  await served.view.send({ jsonrpc: "2.0", method: OTHERS, params: { data: { wrong: true } } });

  expect(setsOf(served)).toStrictEqual([]);
});

/** A host whose view showed `{ at: 1 }`, and what hides the page of its viewer or shows it. */
const hiding = async (): Promise<Attended & { look: (isSeen: boolean) => void }> => {
  const { sight, show: look } = looking(true);
  const made = await attended({ sight });
  await show(made.served, { at: 1 });
  return { ...made, look };
};

test("[HOST-25] a host that is hidden sends the newest again every 2 seconds for 4 minutes, and asks for no heads", async () => {
  const { served, look } = await hiding();
  look(false);
  const count = async (seconds: number): Promise<number> => {
    const before = setsOf(served).length;
    await Array.from({ length: seconds }).reduce<Promise<void>>((earlier) => earlier.then(() => tick(served)), Promise.resolve());
    return setsOf(served).length - before;
  };
  const asked = inputsOf(served, "pages_heads").length;

  expect([await count(10), await count(230), await count(60)]).toStrictEqual([5, 115, 0]);
  expect(inputsOf(served, "pages_heads")).toHaveLength(asked);
});

test("[HOST-25] a set of a view that is hidden goes at the pace of any other", async () => {
  const { served, news, look } = await hiding();
  await news(BESIDE);
  look(false);
  await show(served, { pointer: null });
  await tick(served, 50);

  expect(setsOf(served)).toStrictEqual([{ at: 1 }, { pointer: null }]);
});

test("[HOST-25] a host that is seen again sends the newest once more, and then stops", async () => {
  const { served, look } = await hiding();
  look(false);
  await tick(served, 2000);
  look(true);
  await tick(served, 5000);

  expect(setsOf(served)).toHaveLength(3);
});

test.each<[string, (attended: Attended) => Promise<unknown>]>([
  ["its page has another version", ({ news }) => news({ kind: "result", result: { version: SHOWN + 1, seq: 0, comments: 2 } })],
  ["it is closed", ({ served }) => Promise.race([served.mounted.close(), settle()])],
])("[HOST-24] a host sends no set once %s", async (_name, end) => {
  const made = await attended();
  await show(made.served, { at: 1 });
  await show(made.served, { at: 2 });
  await end(made);
  await tick(made.served, 5000);
  const data: JsonObject = { at: 3 };
  await show(made.served, data);

  expect(setsOf(made.served)).toStrictEqual([{ at: 1 }]);
});

/** A host in company whose Store gives no answer to its first set. */
const failing = async (): Promise<Subject> => {
  const { served, news } = await attended();
  await news(BESIDE);
  served.store.set = failed("Unavailable");
  await show(served, { at: 1 });
  return served;
};

test("[HOST-24] what the Store did not get goes again after a wait that grows, as whatever is the newest then", async () => {
  const served = await failing();
  const sentAfter = async (ms: number): Promise<number> => {
    await tick(served, ms);
    return setsOf(served).length;
  };
  const first = [await sentAfter(124), await sentAfter(1), await sentAfter(249), await sentAfter(1)];
  await show(served, { at: 2 });
  served.store.set = DONE;
  const second = [await sentAfter(499), await sentAfter(1), await sentAfter(5000)];

  expect([first, second]).toStrictEqual([[1, 2, 2, 3], [3, 4, 4]]);
  expect(setsOf(served).at(-1)).toStrictEqual({ at: 2 });
});

test("[HOST-24] the waits between sets that fail add at most syncIntervalMs, and start over once one arrives", async () => {
  const served = await failing();
  await inTurn(Array.from({ length: 10 }), () => tick(served, SYNC_MS));
  const unanswered = setsOf(served).length;
  served.store.set = DONE;
  await tick(served, SYNC_MS);
  served.store.set = failed("Unavailable");
  await show(served, { at: 2 });
  await tick(served, 50);
  await tick(served, 125);

  expect([unanswered, setsOf(served).length]).toStrictEqual([11, 14]);
});

test("[HOST-24] a Store that limits requests is asked again after its retryAfterMs", async () => {
  const { served, news } = await attended();
  await news(BESIDE);
  served.store.set = { kind: "failure", failure: failure({ error: "RateLimited", requestId: "host-1", message: "Slow down.", retryAfterMs: 2000 }) };
  await show(served, { at: 1 });
  await tick(served, 2124);
  const early = setsOf(served).length;
  await tick(served, 1);

  expect([early, setsOf(served).length]).toStrictEqual([1, 2]);
});

test("[HOST-24] after a set that the Store refuses none goes for syncIntervalMs, however often the Store says it has none", async () => {
  const { served, news } = await attended();
  await news(BESIDE);
  served.store.set = failed("LimitExceeded");
  await show(served, { at: 1 });
  await news(here({ mark: "a.2", others: [CAROL], isSet: false }));
  await show(served, { at: 2 });
  await tick(served, SYNC_MS - 1);
  const early = setsOf(served);
  await tick(served, 1);

  expect([early, setsOf(served)]).toStrictEqual([[{ at: 1 }], [{ at: 1 }, { at: 2 }]]);
});

test("[HOST-25] a host that is hidden just after a request failed keeps its view present", async () => {
  const { served, news, look } = await hiding();
  await news(failed("Unavailable"));
  look(false);
  await tick(served, 2000);
  await tick(served, 2000);

  expect(setsOf(served)).toHaveLength(3);
});

test("[HOST-25] after 4 minutes a hidden host sends nothing, not even what its view sets, and the newest at once when it is seen", async () => {
  const { served, look } = await hiding();
  look(false);
  await tick(served, 240_000);
  const before = setsOf(served).length;
  await show(served, { at: 2 });
  await tick(served, 5000);
  const hidden = setsOf(served).length;
  look(true);

  expect(hidden).toBe(before);
  expect(setsOf(served).slice(before)).toStrictEqual([{ at: 2 }]);
});

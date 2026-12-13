import type { Answer } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { type Attended, attended, BESIDE, CAROL, here, inputsOf, OTHERS, PRESENT, show, VIEW_ID } from "./support/attended.ts";
import { failed, heads, initialize, LINK, methodOf, PROBED, probe, settle, subject, tick } from "./support/host.ts";
import { PRESENCE } from "./support/presence.ts";

test("[EXT-2] a host advertises presence exactly when its Store does", async () => {
  const served = subject({ capability: PRESENT });
  await served.view.send({ jsonrpc: "2.0", id: 1, method: "ui/initialize", params: {} });

  expect(JSON.stringify(await served.view.next())).toContain(JSON.stringify({ presence: PRESENCE }).slice(1, -1));
});

test("[HOST-22] a host asks for its view with every request, and with the mark of the last answer", async () => {
  const { served, news } = await attended();
  await news(BESIDE);
  await tick(served);

  expect(inputsOf(served, "pages_heads").map((input) => Object.assign({ here: {} }, input).here)).toStrictEqual([
    { viewId: VIEW_ID },
    { viewId: VIEW_ID, mark: "a.0" },
    { viewId: VIEW_ID, mark: "a.1" },
  ]);
});

test("[PRESENCE-4] a host tells its view of the others whenever they change, and of nobody as long as there is nobody", async () => {
  const { served, news } = await attended();
  const before = await probe(served.view);
  await news(here({ mark: "a.none" }));
  await tick(served);
  const still = await probe(served.view);
  await news(BESIDE);
  const first = await served.view.next();
  await tick(served);
  await news(BESIDE);
  const same = await probe(served.view);
  await tick(served);
  await news(here({ mark: "a.2" }));
  const last = await served.view.next();

  expect([before, still, same]).toStrictEqual([PROBED, PROBED, PROBED]);
  expect([first, last]).toStrictEqual([[CAROL], []].map((others) => ({ jsonrpc: "2.0", method: OTHERS, params: { others } })));
});

test("[PRESENCE-4] a view that starts later than its host knows of the others is told of them", async () => {
  const served = subject({ capability: PRESENT, first: BESIDE });
  await settle();
  const ping = await initialize(served.view);

  expect(methodOf(ping)).toBe("ping");
  expect(await served.view.next()).toStrictEqual({ jsonrpc: "2.0", method: OTHERS, params: { others: [CAROL] } });
});

test("[PRESENCE-4] a host that cannot reach its Store tells its view of nobody, and asks for everyone again", async () => {
  const { served, news } = await attended();
  await news(BESIDE);
  await served.view.next();
  await tick(served);
  await news(failed("Unavailable"));
  const told = await served.view.next();
  await tick(served);
  await news(BESIDE);

  expect(told).toMatchObject({ method: OTHERS, params: { others: [] } });
  expect(await served.view.next()).toMatchObject({ method: OTHERS, params: { others: [CAROL] } });
  expect(inputsOf(served, "pages_heads").at(-1)).toStrictEqual({ url: LINK, here: { viewId: VIEW_ID } });
});

test("[EXT-4] a host whose Store has no presence asks for nobody, and a set goes nowhere", async () => {
  const served = subject();
  await initialize(served.view);
  await show(served, { at: 1 });
  await tick(served);
  await tick(served);

  expect(JSON.stringify(served.hosts)).not.toMatch(/here|presence_set/u);
});

/** How many requests for the heads a host sent by `ms` after news it got at once. */
const askedBy = async ({ served, news }: Attended, [told, ms]: [Answer, number]): Promise<boolean> => {
  await news(told);
  const before = inputsOf(served, "pages_heads").length;
  await tick(served, ms);
  return inputsOf(served, "pages_heads").length > before;
};

test("[HOST-26] after news of others alone a host asks again once nextMs has passed since it asked", async () => {
  expect([await askedBy(await attended(), [BESIDE, 49]), await askedBy(await attended(), [BESIDE, 50])]).toStrictEqual([false, true]);
});

test("[HOST-26] a host asks again at once when the Store took nextMs, or the heads are new too", async () => {
  const slow = await attended();
  await tick(slow.served, 50);
  const commented = here({ mark: "a.1", others: [CAROL] }, { comments: 3 });

  expect([await askedBy(slow, [BESIDE, 0]), await askedBy(await attended(), [commented, 0])]).toStrictEqual([true, true]);
});

const placeless = (): Promise<Attended> => attended({ places: (run) => run(false) });

test("[HOST-20] [HOST-26] a host without a place asks once a second, whoever comes", async () => {
  expect([await askedBy(await placeless(), [BESIDE, 999]), await askedBy(await placeless(), [BESIDE, 1000])]).toStrictEqual([false, true]);
});

test("[PRESENCE-8] [HOST-22] a view never learns its viewId", async () => {
  const { served, news } = await attended();
  await news(BESIDE);

  expect(JSON.stringify(await served.view.next())).not.toContain(VIEW_ID);
});

test("[HOST-22] a host takes an answer without here as one of nobody", async () => {
  const { served, news } = await attended();
  await news(heads({ comments: 3 }));
  await tick(served);

  expect(await probe(served.view)).toStrictEqual(PROBED);
});

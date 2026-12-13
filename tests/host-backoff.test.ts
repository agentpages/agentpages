import type { Answer, Capability } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { CAPABILITY, COUNTED, failed, heads, settle, subject, type Subject, tick, UNKNOWN } from "./support/host.ts";
import { rateLimited } from "./support/shell.ts";
import { inTurn } from "./support/store.ts";

const STEP_MS = 125;

/** How long a host waits until it asks for the heads again. It lets the time go by in steps. */
const waited = async (served: Subject, ms = 0): Promise<number> => {
  const { length } = served.hosts;
  await tick(served, STEP_MS);
  return served.hosts.length > length ? ms + STEP_MS : waited(served, ms + STEP_MS);
};

/** How long a host waits after its first heads, which are new to it, and then after each of these answers. */
const waits = async (answers: Answer[], serving: Parameters<typeof subject>[0] = {}): Promise<number[]> => {
  const served = subject(serving);
  const found: number[] = [];
  await settle();
  await inTurn([...answers, heads()], async (answer) => {
    served.store.heads = answer;
    found.push(await waited(served));
  });
  return found;
};

const DOWN = failed("Unavailable");

const SYNCING_OFTEN: Capability = { ...CAPABILITY, limits: { ...CAPABILITY.limits, syncIntervalMs: 2500 } };

test("[HOST-10] a host waits longer after each pages_heads in a row that gets no answer, and as before once one does", async () => {
  expect(await waits([DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, heads(), DOWN])).toStrictEqual([STEP_MS, 1000, 1000, 1000, 1000, 2000, 4000, 1000, 1000]);
});

test("[HOST-10] a host waits no longer than syncIntervalMs, however often it gets no answer", async () => {
  expect(await waits([DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN], { capability: SYNCING_OFTEN })).toStrictEqual([STEP_MS, 1000, 1000, 1000, 1000, 2000, 2500, 2500, 2500]);
});

test("[HOST-10] a host waits at least as long as the Store says, and no less than after an answer", async () => {
  expect(await waits([rateLimited(3000), rateLimited(100), rateLimited(6000)], { capability: SYNCING_OFTEN })).toStrictEqual([STEP_MS, 3125, 1000, 6500]);
});

test("[HOST-10] an error that is not for now ends the longer waits, as an answer does", async () => {
  expect(await waits([DOWN, DOWN, DOWN, DOWN, DOWN, failed("Internal"), DOWN, UNKNOWN])).toStrictEqual([STEP_MS, 1000, 1000, 1000, 1000, 2000, 1000, 1000, 1000]);
});

test("[HOST-10] a host whose first pages_heads gets no answer asks again", async () => {
  const asked: string[] = [];
  const host = ({ requestId }: { requestId: string }): Promise<Answer> => {
    asked.push(requestId);
    return Promise.resolve(DOWN);
  };
  const served = subject({ link: { host, view: () => Promise.resolve(DOWN) } });
  await settle();
  await tick(served, 1000);
  expect(asked).toHaveLength(2);
});

test("[HOST-10] a host that could not ask for a while then learns what changed", async () => {
  const served = subject();
  await settle();
  served.store.heads = DOWN;
  await waited(served);
  await waited(served);
  served.store.heads = heads({ comments: 3 });
  await waited(served);
  expect(served.events).toStrictEqual([COUNTED, { kind: "comments", comments: 3 }]);
});

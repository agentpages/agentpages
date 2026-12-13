import type { Visitor } from "@agentpages/server";
import { expect, test } from "vitest";
import { ANYONE, VIEWER } from "./support/holds.ts";
import { CAPABILITY, hereIn, type Meeting, meeting, type OpenView, openView, PRESENCE } from "./support/presence.ts";
import { errorOf, inTurn, type WorldOptions } from "./support/store.ts";

const SHOWN = { at: 1 };

/** Whose of these views `by` sees, by what they show. */
const numbersOf = async (by: OpenView): Promise<unknown[]> => hereIn(await by.look()).others.map(({ data }) => data.at);

/** Sets views of `principal` with these numbers, one after the other, and says what came of each. */
const setting = async ({ target, url }: Meeting, [numbers, principal]: [number[], Visitor]): Promise<unknown[]> => {
  const outcomes: unknown[] = [];
  await inTurn(numbers, async (at) => { outcomes.push(errorOf(await openView({ target, url }, [at, principal]).set({ at }))); });
  return outcomes;
};

/** A Store whose pages have room for `maxViews` views. */
const roomFor = (maxViews: number): WorldOptions => ({ config: { capability: { ...CAPABILITY, presence: { ...PRESENCE, maxViews } } } });

/** A view of somebody else each time. */
const personAt = (made: Meeting, at: number): OpenView => openView(made, [at, { kind: "viewer", subject: `person-${at}` }]);

const from = (first: number, count: number): number[] => Array.from({ length: count }, (_, at) => first + at);

test("[PRESENCE-7] an eleventh view of a person takes the place of their oldest, which then has none, and nobody else loses theirs", async () => {
  const made = await meeting(roomFor(11));
  await made.carol.set({ at: "carol" });
  const set = await setting(made, [from(10, 11), VIEWER]);
  const again = await setting(made, [[20, 10], VIEWER]);
  const seen = await numbersOf(openView(made, [99, { kind: "viewer", subject: "dora" }]));

  expect([set, again]).toStrictEqual([Array.from({ length: 11 }), [undefined, "LimitExceeded"]]);
  expect(new Set(seen)).toStrictEqual(new Set(["carol", ...from(11, 10)]));
});

test("[PRESENCE-7] those who are not signed in have half of maxViews together, so that no made-up views keep a person out", async () => {
  const made = await meeting(roomFor(5));
  const guests = await setting(made, [from(10, 3), ANYONE]);
  const people = await Promise.all(from(20, 4).map((at) => personAt(made, at).set({ at })));

  expect(guests).toStrictEqual([undefined, undefined, "LimitExceeded"]);
  expect(people.map(errorOf).filter((error) => error !== undefined)).toStrictEqual(["LimitExceeded"]);
});

test("[PRESENCE-7] a page that is full of people has no room for someone who is not signed in", async () => {
  const made = await meeting(roomFor(3));
  await Promise.all(from(20, 3).map((at) => personAt(made, at).set({ at })));

  expect(await setting(made, [[10], ANYONE])).toStrictEqual(["LimitExceeded"]);
});

test("[PRESENCE-7] a page for one view has room for someone who is not signed in", async () => {
  const made = await meeting(roomFor(1));

  expect(await setting(made, [[10], ANYONE])).toStrictEqual([undefined]);
  expect(await openView(made, [11, ANYONE]).set({})).toMatchObject({ failure: { error: "LimitExceeded", message: "As many views of the page are present as can be, of all or of this viewer. Close one." } });
});

test.each([
  ["no character", ""],
  ["256 characters", "a".repeat(256)],
])("[COMMON-7] a viewer whose name has %s is told so at every request, and nobody else is touched", async (_name, name) => {
  const made = await meeting();
  const dora = openView(made, [3, { kind: "viewer", subject: "dora", name }]);
  const refused = await Promise.all([dora.set(SHOWN), dora.look()]);
  await made.bob.set(SHOWN);

  expect(refused).toMatchObject(Array.from({ length: 2 }, () => ({ failure: { error: "InvalidParams", message: "principal: The name of the viewer must be 1 to 255 characters. Change it where they sign in." } })));
  expect(await numbersOf(made.carol)).toStrictEqual([SHOWN.at]);
});

test("[COMMON-7] a name of 255 characters is shown", async () => {
  const made = await meeting();
  const name = "\u{1F600}".repeat(255);
  await openView(made, [3, { kind: "viewer", subject: "dora", name }]).set(SHOWN);

  expect(hereIn(await made.carol.look()).others.map((other) => other.name)).toStrictEqual([name]);
});

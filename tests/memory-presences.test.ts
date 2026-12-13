import { createMemoryPresences, type Presences } from "@agentpages/server";
import { expect, test } from "vitest";
import { counter, type ManualTimers, manualTimers } from "./support/bridge.ts";

const BOB = { pageId: "page", key: "bob" };
const CAROL = { pageId: "page", key: "carol" };
const DAVE = { pageId: "other", key: "dave" };

const NEW = "epoch-1.0";

const SHOWN = { name: "Guest", data: { at: 1 } };

const making = (): { presences: Presences; timers: ManualTimers; heard: string[] } => {
  const timers = manualTimers();
  const epochs = counter("epoch-");
  const presences = createMemoryPresences({ timers, id: epochs });
  const heard: string[] = [];
  return { presences, timers, heard };
};

test("[PRESENCE-4] whoever watches a page is told when a view comes, shows something else or goes, and hears nothing of another page", () => {
  const { presences, timers, heard } = making();
  const cancel = presences.watch("page", () => { heard.push("page"); });
  const steps = [
    (): void => { presences.stay(BOB)(1); },
    (): void => { presences.set(BOB, SHOWN); },
    (): void => { presences.set(BOB, SHOWN); },
    (): void => { presences.set(BOB, { ...SHOWN, data: {} }); },
    (): void => { presences.stay(DAVE)(1); },
    (): void => { presences.set(DAVE, SHOWN); },
    (): void => { timers.advance(1); },
    (): void => { cancel(); presences.stay(CAROL); },
  ];
  const told = steps.map((step) => {
    step();
    return heard.splice(0).length;
  });

  expect(told).toStrictEqual([1, 1, 0, 1, 0, 0, 1, 0]);
});

test("[PRESENCE-4] nobody is told when a view goes that showed nothing, and what the others see stays the same", () => {
  const { presences, timers, heard } = making();
  presences.stay(CAROL);
  presences.stay(BOB)(1);
  presences.watch("page", () => { heard.push("page"); });
  const before = presences.read(CAROL);
  timers.advance(1);

  expect(heard).toStrictEqual([]);
  expect([before, presences.read(CAROL)]).toStrictEqual([{ mark: NEW, others: [], isSet: false, isAlone: false }, { mark: NEW, others: [], isSet: false, isAlone: true }]);
});

test("[PRESENCE-6] a view that stays several times goes once each of them was over for as long as it lingers", () => {
  const { presences, timers } = making();
  const [first, second] = [presences.stay(BOB), presences.stay(BOB)];
  const isThere = (): boolean => !presences.read(CAROL).isAlone;
  first(5);
  timers.advance(5);
  const still = isThere();
  second(2);
  presences.stay(BOB)(5);
  timers.advance(4);
  const lingers = isThere();
  timers.advance(1);

  expect([still, lingers, isThere()]).toStrictEqual([true, true, false]);
});

test("[PRESENCE-11] a page is forgotten once nobody is there and nobody watches it", () => {
  const { presences, timers } = making();
  const pass = (): string => {
    presences.stay(BOB)(1);
    presences.set(BOB, SHOWN);
    timers.advance(1);
    return presences.read(CAROL).mark;
  };
  const unwatched = pass();
  const cancel = presences.watch("page", () => {});
  const watched = pass();
  cancel();
  const left = presences.read(CAROL).mark;
  presences.stay(CAROL);
  const cancelled = presences.watch("page", () => {});
  const alone = pass();
  cancelled();

  expect(unwatched).toBe(NEW);
  expect(watched).not.toBe(NEW);
  expect(left).toBe(NEW);
  expect([alone, presences.read(CAROL).mark]).toStrictEqual([alone, alone]);
  expect(alone).not.toBe(NEW);
});

test("[PRESENCE-7] the views of a page are listed in the order in which they came, with who set them", () => {
  const { presences } = making();
  presences.stay(BOB);
  presences.stay(CAROL);
  presences.set(CAROL, SHOWN);
  presences.set(BOB, { ...SHOWN, person: "b" });
  const before = presences.attending("page");
  presences.unset(BOB);
  const mark = presences.read(CAROL).mark;
  presences.unset(BOB);

  expect(before).toStrictEqual([{ key: "bob", isSet: true, person: "b" }, { key: "carol", isSet: true }]);
  expect(presences.attending("page").map(({ isSet }) => isSet)).toStrictEqual([false, true]);
  expect([presences.read(CAROL).others, presences.read(CAROL).mark]).toStrictEqual([[], mark]);
  expect(presences.attending("none")).toStrictEqual([]);
});

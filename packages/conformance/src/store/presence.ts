import { type Empty, type HeadsResult, type Here, HOST_OPERATION_SCHEMAS, ID_PATTERN, type JsonObject, type Present, type PresenceLimits } from "@agentpages/protocol";
import type { Driver } from "../contract.js";
import { settled } from "../settled.js";
import { anonymous, type Cases, LINK_READ, linkOf, objectOfBytes, opId, PRIVATE, SET_ACCESS, sharing, viewer, type Visit } from "./kit.js";
import type { StateOp } from "./surface.js";
import { authorsOf, collected, hostOf, saying, scene, START } from "./threads.js";

export const HEADS: StateOp<HeadsResult> = { name: "pages_heads", result: HOST_OPERATION_SCHEMAS.pages_heads.result };
export const SET: StateOp<Empty> = { name: "presence_set", result: HOST_OPERATION_SCHEMAS.presence_set.result };

/** Longer than a view is there after its last request, and no longer than a person waits to see another leave. */
const GONE_MS = 5000;

const limitsIn = ({ capability }: Driver): PresenceLimits => Object.assign({}, capability.presence);

/** A view that a host shows a viewer. */
interface Open {
  /** Shows `data` to the others, and says how that went. */
  show: (data: JsonObject) => Promise<string>;
  /** What the Store says of the others, to a host that knows a `mark` or lets it wait. */
  look: (known?: object, asked?: object) => Promise<Here>;
  others: () => Promise<Present[]>;
}

const openFor = (driver: Driver, visit: Visit): Open => {
  const viewId = opId();
  const host = hostOf(driver, visit);
  const look = async (known: object = {}, asked: object = {}): Promise<Here> => Object.assign({}, (await host.ok(HEADS, { here: { viewId, ...known }, ...asked })).here);
  return { look, show: (data) => host.outcome(SET, { viewId, data }), others: async () => (await look()).others };
};

/** The views of viewers 2, 3 and so on of page 1, which anyone with its link may read. */
const opened = async (driver: Driver, count: number): Promise<Open[]> => {
  const url = await linkOf(driver, [1, LINK_READ]);
  return Array.from({ length: count }, (_, at) => openFor(driver, viewer(at + 2, url)));
};

const pairOf = async (driver: Driver): Promise<[Open, Open]> => {
  const [first, second] = await opened(driver, 2);
  return [Object.assign({}, first), Object.assign({}, second)];
};

const dataOf = (others: Present[]): JsonObject[] => others.map(({ data }) => data);

/** Lets the time of the Store pass until it answers. */
const passing = <T>(driver: Driver, answer: Promise<T>): Promise<T> => {
  const state = { isOver: false };
  const over = answer.finally(() => {
    state.isOver = true;
  });
  const pass = async (): Promise<T> => {
    driver.advance(1);
    await settled();
    return state.isOver ? over : pass();
  };
  return pass();
};

/** Asks `look` again and again until it brings what another view shows. */
const until = async (look: () => Promise<Here>, at: string): Promise<Here> => {
  const here = await look();
  await settled();
  return here.mark === at ? until(look, at) : here;
};

export const PRESENCE_CASES: Cases = {
  "[PRESENCE-3] [PRESENCE-4] [HOST-21] every other view of the page sees the last data a view set, and the view itself does not": async (driver) => {
    const views = await opened(driver, 3);
    const elsewhere = openFor(driver, viewer(2, await linkOf(driver, [2, LINK_READ])));
    const seen = (): Promise<JsonObject[][]> => collected([...views, elsewhere], async ({ others }) => dataOf(await others()));
    const before = await seen();
    const [first] = views;
    const set = await collected([{ at: 1 }, { at: 2, last: [null] }], (data) => Promise.resolve(first?.show(data)));
    return { got: [before, set, await seen()], want: [[[], [], [], []], ["done", "done"], [[], [{ at: 2, last: [null] }], [{ at: 2, last: [null] }], []]] };
  },

  "[PRESENCE-5] whoever may read the page sets and sees presence, and nobody else": async (driver) => {
    const { alice, url } = await scene(driver);
    const visits = [viewer(1, url), viewer(2, url), anonymous(url)];
    const set = (): Promise<string[]> => collected(visits, (visit) => openFor(driver, visit).show({}));
    const allowed = await set();
    const seen = await openFor(driver, anonymous(url)).others();
    await alice.ok(SET_ACCESS, sharing(1, PRIVATE));
    return { got: [allowed, seen.length, await set()], want: [["done", "done", "done"], 3, ["done", "Forbidden", "Forbidden"]] };
  },

  "[PRESENCE-6] a view is there for 5 seconds after its last request ended, whichever that was, and then gone": async (driver) => {
    const [bob, carol] = await pairOf(driver);
    await bob.show({});
    driver.advance(GONE_MS - 1);
    await bob.look();
    driver.advance(GONE_MS - 1);
    const before = await carol.others();
    driver.advance(1);
    return { got: [before.length, await carol.others(), (await bob.look()).isSet], want: [1, [], false] };
  },

  "[PRESENCE-7] data of maxDataBytes, as UTF-8 JSON, is shown, and one byte more is beyond the limit and changes nothing": async (driver) => {
    const [bob, carol] = await pairOf(driver);
    const { maxDataBytes } = limitsIn(driver);
    const largest = objectOfBytes(maxDataBytes);
    const got = [await bob.show({ ...largest }), await bob.show({ ...objectOfBytes(maxDataBytes + 1) })];
    return { got: [got, dataOf(await carol.others())], want: [["done", "LimitExceeded"], [largest]] };
  },

  "[PRESENCE-7] maxViews views of a page are present, one more is beyond the limit, and those that are can go on": async (driver) => {
    const { maxViews } = limitsIn(driver);
    const views = await opened(driver, maxViews + 1);
    const set = await collected(views, ({ show }) => show({}));
    const again = await collected(views, ({ show }) => show({ again: true }));
    const want = [...views.slice(1).map(() => "done"), "LimitExceeded"];
    return { got: [set, again], want: [want, want] };
  },

  "[PRESENCE-8] the key of a view is an id that stays, another for each view and on every page, and not the viewId": async (driver) => {
    const [first, second] = [await linkOf(driver, [1, LINK_READ]), await linkOf(driver, [2, LINK_READ])];
    const viewId = opId();
    const setOn = (url: string, id: string): Promise<string> => hostOf(driver, viewer(2, url)).outcome(SET, { viewId: id, data: { id } });
    const keysOn = async (url: string): Promise<string[]> => (await openFor(driver, viewer(3, url)).others()).map(({ key }) => key);
    await collected([first, first, second], (url) => setOn(url, viewId));
    const early = await keysOn(first);
    await setOn(first, opId());
    const [late, elsewhere] = [await keysOn(first), await keysOn(second)];
    const keys = [...late, ...elsewhere];
    return {
      got: [late.slice(0, 1), keys.length, new Set([...keys, viewId]).size, keys.map((key) => ID_PATTERN.test(key))],
      want: [early, 3, 4, [true, true, true]],
    };
  },

  "[PRESENCE-9] the name of a view is the one its viewer has in the threads of the page, and Guest without one there": async (driver) => {
    const { url } = await scene(driver);
    const [bob, carol] = [{ ...viewer(2, url), name: "Bob" }, viewer(3, url)];
    const threads = await collected([bob, carol], (visit) => hostOf(driver, visit).ok(START, saying(1)));
    await collected([bob, carol, anonymous(url)], (visit) => openFor(driver, visit).show({}));
    const others = await openFor(driver, viewer(1, url)).others();
    return {
      got: [threads.flatMap(authorsOf).map((author) => Object.assign({}, author).name), others.map(({ name }) => name)],
      want: [["Bob", undefined], ["Bob", "Guest", "Guest"]],
    };
  },

  "[PRESENCE-10] what data says of a key and a name is only data": async (driver) => {
    const [bob, carol] = await pairOf(driver);
    await carol.show({});
    const key = (await bob.others()).map((present) => present.key).join("");
    const claim = { key, name: "Carol", others: [], isSet: true };
    const url = await linkOf(driver, [2, LINK_READ]);
    await openFor(driver, viewer(3, url)).show(claim);
    const others = await openFor(driver, viewer(2, url)).others();
    return { got: [others.map(({ name }) => name), dataOf(others), others.some((present) => present.key === key)], want: [["Guest"], [claim], false] };
  },

  "[PRESENCE-11] presence moves no number of the page": async (driver) => {
    const url = await linkOf(driver, [1, LINK_READ]);
    const heads = (): Promise<HeadsResult> => hostOf(driver, viewer(3, url)).ok(HEADS, {});
    const before = await heads();
    await openFor(driver, viewer(2, url)).show({ at: 1 });
    return { got: await heads(), want: before };
  },

  "[HOST-22] a host is told whether the Store has what its view set, and gets the same mark until the others differ": async (driver) => {
    const [bob, carol] = await pairOf(driver);
    const first = await bob.look();
    await bob.show({ at: 1 });
    const own = await bob.look();
    await carol.show({ at: 1 });
    const other = await bob.look();
    await carol.show({ at: 1 });
    const same = await bob.look();
    await carol.show({ at: 2 });
    const marks = [first, own, other, same, await bob.look()].map(({ mark }) => mark);
    return {
      got: [[first.isSet, own.isSet], marks.map((mark) => marks.indexOf(mark))],
      want: [[false, true], [0, 0, 2, 2, 4]],
    };
  },

  "[HOST-23] a host that waits learns of another view, of what it shows next and of its leaving": async (driver) => {
    const [bob, carol] = await pairOf(driver);
    const waiting = { after: { version: 1, seq: 0, viewerSeq: 0, comments: 0 }, waitMs: driver.capability.limits.maxWaitMs };
    const steps = [(): Promise<unknown> => carol.show({ at: 1 }), (): Promise<unknown> => carol.show({ at: 2 }), (): Promise<unknown> => {
      driver.advance(GONE_MS);
      return settled();
    }];
    const learned: JsonObject[][] = [];
    await collected(steps, async (step) => {
      const { mark } = await bob.look();
      const waited = until(() => passing(driver, bob.look({ mark }, waiting)), mark);
      await step();
      learned.push(dataOf((await waited).others));
    });
    return { got: learned, want: [[{ at: 1 }], [{ at: 2 }], []] };
  },

  "[HOST-23] nextMs is at least 50, and at least 10 for each view present": async (driver) => {
    const { maxViews } = limitsIn(driver);
    const views = await opened(driver, maxViews);
    const first = views.slice(0, 1);
    const alone = await collected(first, ({ look }) => look());
    await collected(views, ({ show }) => show({}));
    const full = await collected(first, ({ look }) => look());
    return {
      got: [...alone, ...full].map(({ nextMs, others }) => [others.length, nextMs >= Math.max(50, 10 * (others.length + 1))]),
      want: [[0, true], [maxViews - 1, true]],
    };
  },
};

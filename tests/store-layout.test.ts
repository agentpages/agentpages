import { type DeckEditResult, type DeckOp, type LayoutFinding, type PartReport, RENDER_DEFAULTS, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Picture, Renderer } from "@agentpages/server";
import { beforeEach, expect, test, vi } from "vitest";
import { slides } from "./support/deck-tools.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { call, errorOf, inTurn, op, PAGE, resultOf, saved, type World } from "./support/store.ts";
import { storeDeck } from "./support/stored-deck.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  return () => vi.useRealTimers();
});

const deckWith = async (renderer?: Renderer): Promise<World> => (await storeDeck(renderer === undefined ? {} : { renderer })).target;

/** An edit that must be made, under the `opId` of a number. */
const edit = async (target: World, [id, ...ops]: [number, ...DeckOp[]]): Promise<DeckEditResult> =>
  resultOf(TOOL_SCHEMAS.deck_edit.result, await call(target, ["deck_edit", { pageId: PAGE, opId: op(id), ops }]));

const box = { x: 100, y: 1000, width: 400, height: 60 };

const EMPTY: LayoutFinding = { kind: "empty", elements: [{ id: "t1", box }] };

const pictureOf = (reports: Partial<PartReport>[], seq = 1): Picture => ({ ...PICTURE, inspection: { seq, parts: ["s1"], reports: reports.map((report) => ({ part: "s1", findings: [], truncated: false, ...report })) } });

const ONE = slides(`<section id="s1"><p id="t1">One</p></section>`);

/** What the answer to a first edit says of its one slide. */
const layoutOf = async (renderer?: Renderer): Promise<string | undefined> => (await edit(await deckWith(renderer), [20, ONE])).layout;

test("[DECK-88] an edit says of each finding which slide and elements it is on, what is wrong and what would mend it", async () => {
  const findings: LayoutFinding[] = [
    { kind: "off_canvas", elements: [{ id: "t1", box }], past: { left: 3, bottom: 40 } },
    { kind: "overflow", elements: [{ id: "t1", box }], content: { width: 400, height: 180 } },
    { kind: "touching", elements: [{ id: "t1", box }, { id: "t2", box: { ...box, x: 503 } }], gap: 3 },
    { kind: "overlap", elements: [{ id: "t1", box }, { id: "t2", box: { ...box, x: -20 } }], area: 1200 },
    { kind: "contrast", elements: [{ id: "t1", box }], ratio: 3.2, least: 4.5, color: "#e2583e", behind: "#f6efe3" },
    { kind: "small_text", elements: [{ id: "t1", box }], size: 14, least: 24 },
  ];
  const { renderer } = rendererOf(pictureOf([{ findings }, { part: "s2", findings: [EMPTY], truncated: true }]));

  expect((await layoutOf(renderer))?.split("\n")).toStrictEqual([
    "Checked at seq 1.",
    "s1: t1 (400x60 at 100,1000) off_canvas: 3 px past the left edge and 40 px past the bottom edge of the slide. Move it in, or make it smaller.",
    "s1: t1 (400x60 at 100,1000) overflow: what it holds needs 400x180. Enlarge the box, cut words or lower the font-size.",
    "s1: t1 (400x60 at 100,1000) and t2 (400x60 at 503,1000) touching: only 3 px between their words, which read as one. Add a gap, or shrink one.",
    "s1: t1 (400x60 at 100,1000) and t2 (400x60 at -20,1000) overlap: they share 1200 square px, which hides words. Move or shrink one.",
    "s1: t1 (400x60 at 100,1000) contrast: #e2583e on #f6efe3 has a ratio of 3.2. Change a colour until it is 4.5 or more.",
    "s1: t1 (400x60 at 100,1000) small_text: 14 px is too small to read from afar. Use 24 px or more.",
    "s2: t1 (400x60 at 100,1000) empty: it has no words. Write some, or delete it.",
    "s2: there is more. Mend these first.",
  ]);
});

test("[DECK-81] an edit on whose slides nothing looks wrong has no layout", async () => {
  const answer = await edit(await deckWith(rendererOf(pictureOf([{}])).renderer), [20, ONE]);

  expect(Object.keys(answer)).toStrictEqual(["seq", "text", "notices"]);
});

test("[DECK-88] an edit says when its slides were looked at after a later commit", async () => {
  const { renderer } = rendererOf(pictureOf([{ findings: [EMPTY] }], 3));

  expect(await layoutOf(renderer)).toMatch(/^Checked at seq 3, which is later than this edit: somebody changed the page in between\.\ns1: /u);
});

const THREE = slides(`<style>:root { --ink: #102030 } .title { color: var(--ink) } .wide { width: 900px }</style>${["s1", "s2", "s3"].map((id) => `<section id="${id}"><h1 id="${id}t" class="title wide">${id}</h1></section>`).join("")}`);

const EDITS: { name: string; ops: DeckOp[]; looks: string[][] }[] = [
  { name: "that writes on two slides", ops: [{ op: "set", target: { element: "s3t" }, style: { left: "9px" } }, { op: "set", target: { element: "s1t" }, style: { left: "9px" } }], looks: [["s1", "s3"]] },
  { name: "that adds a slide with a colour of its own", ops: [slides(`<style>:root { --sky: #88aaff }</style><section id="s4"><p>New</p></section>`)], looks: [["s4"]] },
  { name: "of what a colour is", ops: [{ op: "set", target: { theme: true }, attrs: { colors: { ink: "#000000" } } }], looks: [["s1", "s2", "s3"]] },
  { name: "of what one of two styles is", ops: [{ op: "set", target: { theme: true }, attrs: { styles: { title: { color: "#000000" } } } }], looks: [["s1", "s2", "s3"]] },
  { name: "of what every heading is", ops: [{ op: "set", target: { theme: true }, attrs: { kinds: { h1: { color: "#000000" } } } }], looks: [["s1", "s2", "s3"]] },
  { name: "of the size", ops: [{ op: "set", target: { deck: true }, attrs: { size: "4:3" } }], looks: [["s1", "s2", "s3"]] },
  { name: "that removes a slide", ops: [{ op: "delete", target: { slide: "s2" }, force: true }], looks: [] },
  { name: "of the title", ops: [{ op: "set", target: { deck: true }, attrs: { title: "Three" } }], looks: [] },
];

test.each(EDITS)("[DECK-81] an edit $name has the slides it changed looked at, all in one go", async ({ ops, looks }) => {
  const { renderer, jobs } = rendererOf(pictureOf([]));
  const target = await deckWith(renderer);
  await edit(target, [20, THREE]);
  await edit(target, [21, ...ops]);

  expect(jobs[0]).toMatchObject({ ...RENDER_DEFAULTS, pageId: PAGE, version: 1 });
  expect(jobs.map(({ parts }) => parts)).toStrictEqual([["s1", "s2", "s3"], ...looks]);
  expect(vi.getTimerCount()).toBe(0);
});

test.each([[100, undefined], [101, "Checked at seq 1.\nOnly the first 100 of 101 slides were checked."]])("[DECK-81] of %i slides the first 100 are looked at", async (count, layout) => {
  const { renderer, jobs } = rendererOf(pictureOf([]));
  const many = slides(Array.from({ length: count }, (_, at) => `<section id="p${at}"></section>`).join(""));

  expect((await edit(await deckWith(renderer), [20, many])).layout).toBe(layout);
  expect(jobs.map(({ parts }) => [parts.length, parts.at(-1)])).toStrictEqual([[100, "p99"]]);
});

const BUSY = "The layout was not checked: the browser is busy. Call pages_render with `part` to see it.";

const FAILED = "The layout was not checked: the browser failed. Call pages_render with `part` to see it.";

test("[DECK-89] without a browser, or with one that is busy or broken, an edit is made and says in a line that nobody looked", async () => {
  const outcomes = [{ kind: "busy", retryAfterMs: 700 } as const, { kind: "overrun" } as const, new Error("The browser is gone."), PICTURE];

  expect(await inTurn([undefined, ...outcomes.map((outcome) => rendererOf(outcome).renderer)], layoutOf)).toStrictEqual(["The layout was not checked: this Store has no browser.", BUSY, FAILED, FAILED, FAILED]);
});

/** Something that one side gives and the other waits for. */
const sign = (): { give: () => void; given: Promise<void> } => {
  const one = { give: (): void => {}, given: Promise.resolve() };
  one.given = new Promise((resolve) => { one.give = resolve; });
  return one;
};

test("[DECK-89] an edit is stored before its slides are looked at, waits no longer than 5 seconds, and a browser whose turn comes later is told so", async () => {
  const { renderer: fast, jobs } = rendererOf(PICTURE);
  const [waiting, turn] = [sign(), sign()];
  const told: unknown[] = [];
  const target = await deckWith({
    ...fast,
    render: async (begin) => {
      waiting.give();
      await turn.given;
      return fast.render(begin).catch((error: unknown) => {
        told.push(error);
        throw error;
      });
    },
  });
  const answers: DeckEditResult[] = [];
  const answering = edit(target, [20, ONE]).then((answer) => answers.push(answer));
  await waiting.given;
  const stored = resultOf(TOOL_SCHEMAS.deck_read.result, await call(target, ["deck_read", { pageId: PAGE, view: { kind: "outline" } }]));
  await vi.advanceTimersByTimeAsync(4999);
  const early = answers.length;
  await vi.advanceTimersByTimeAsync(1);
  await answering;
  turn.give();
  await vi.advanceTimersByTimeAsync(0);

  expect([stored.seq, early, answers.map(({ layout }) => layout), jobs, told]).toStrictEqual([1, 0, [BUSY], [], [new Error("Nobody waits for the report any more.")]]);
});

test("[REL-24] the log record of an edit has the seq that it made", async () => {
  const target = await deckWith();
  const { seq } = await edit(target, [20, ONE]);

  expect([seq, target.logs.at(-1)]).toMatchObject([1, { method: "deck_edit", seq }]);
});

test("[DECK-90] a repeated edit has its first result with a look at the slides as they are by then, and no record has either look", async () => {
  const picture = pictureOf([{ findings: [EMPTY] }]);
  const { renderer, jobs } = rendererOf(picture);
  const target = await deckWith(renderer);
  const { layout: first, ...made } = await edit(target, [20, ONE]);
  Object.assign(picture, pictureOf([{}], 2));
  const again = await edit(target, [20, ONE]);

  expect(first).toContain("empty");
  expect(again).toStrictEqual(made);
  expect(jobs.map(({ parts }) => parts)).toStrictEqual([["s1"], ["s1"]]);
  expect(JSON.stringify(await saved(target.storage))).not.toContain("Checked at seq");
});

test.each([{ kept: "s1" }, { kept: ["s1", 2] }])("[DECK-90] a repeated edit whose record has no ids of slides but $kept fails, and no browser is asked", async ({ kept }) => {
  const { renderer, jobs } = rendererOf(pictureOf([]));
  const target = await deckWith(renderer);
  await edit(target, [20, ONE]);
  const records = await target.storage.scan({ prefix: `page/${PAGE}/op/`, limit: 100 });
  await target.storage.transact([], (tx) => {
    records.forEach(([key, record]) => { tx.put(key, Object.assign({}, record, { slides: kept })); });
    return Promise.resolve();
  });
  const again = await call(target, ["deck_edit", { pageId: PAGE, opId: op(20), ops: [ONE] }]);

  expect([errorOf(again), jobs.length]).toStrictEqual(["Internal", 1]);
});

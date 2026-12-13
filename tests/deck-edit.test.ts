import { createSlideDocument, thingOf, thingsFrom } from "@agentpages/deck";
import { expect, test } from "vitest";
import { agentDoes, entriesOf, grouped, insertAt, invalid, merging, type Open, personPuts, readingOf, saying, shape, slideWith, SLIDES, thing } from "./support/deck-live.ts";
import { asking, kept, refusalOf } from "./support/prose-live.ts";

const refused = (slide: Open<unknown>, ...ops: unknown[]): unknown => refusalOf(SLIDES.model.edit(slide, asking(ops)));

const insert = (...things: object[]): object => insertAt("elements", ...things);

const insertAfter = (of: string): object => ({ op: "insert", root: "elements", things: [thing("n")], at: { side: "after", of } });

test("[DECK-9] an insert makes things with all that they hold, in order, and gives an id to each that has none", () => {
  const slide = { ...kept(), of: SLIDES };
  const holds = [{ kind: "text", set: { tag: "h1", color: "#112233" } }, { kind: "shape", holds: [{ kind: "line" }, { kind: "chart" }, { kind: "video" }] }];
  const answer = SLIDES.model.edit(slide, asking([insert({ kind: "group", holds }, { kind: "text" })]));
  agentDoes(slide, insert({ kind: "group", holds }, { kind: "text" }));
  const { elements } = readingOf(slide).slide;

  expect(elements).toMatchObject([
    { kind: "group", children: [{ kind: "text", attributes: { tag: "h1" }, style: { color: "#112233" } }, { kind: "shape", children: [{ kind: "line" }, { kind: "chart" }, { kind: "video" }] }] },
    { kind: "text", children: [] },
  ]);
  expect(answer).toMatchObject({ ok: true, value: { answer: readingOf(slide), change: { notices: [] } } });
  expect(Object.keys(readingOf(slide).hashes).filter((id) => /^[a-z][a-z2-9]{4}$/u.test(id))).toHaveLength(7);
});

test("[DECK-9] an op builds on those before it, and an edit that changes nothing is none", () => {
  const slide = grouped();
  agentDoes(slide, insertAfter("a"), { op: "move", root: "elements", ids: ["d"], at: { side: "before", of: "n" } }, { op: "set", root: "elements", id: "n", set: { top: "1px", left: "1px" } }, { op: "set", root: "elements", id: "n", set: { left: null } });

  expect(shape(slide)).toBe("a d n g(b c)");
  expect(readingOf(slide).slide.elements[2]?.style).toStrictEqual({ top: "1px" });
  expect(agentDoes(slide, { op: "set", root: "elements", id: "n", set: { top: "1px", left: null } }, { op: "set", root: "slide", set: { lang: null } })).toBeNull();
});

test("[DECK-9] a number that is set to another is the other", () => {
  const slide = slideWith(thing("a", { set: { step: 1 } }));
  agentDoes(slide, { op: "set", root: "elements", id: "a", set: { step: 2 } });

  expect(readingOf(slide).slide.elements[0]?.attributes).toStrictEqual({ step: 2 });
});

test("[DECK-22] a slide and its elements name styles by id, and have a look and attributes of their own", () => {
  const slide = slideWith(thing("a", { set: { "class/s2": true, "class/s1": true, step: 2 } }));
  agentDoes(slide, { op: "set", root: "slide", set: { "class/s3": true, background: "#ffffff", transition: "fade" } });

  expect(readingOf(slide).slide).toMatchObject({ classes: ["s3"], style: { background: "#ffffff" }, attributes: { transition: "fade" }, elements: [{ classes: ["s1", "s2"], style: {}, attributes: { step: 2 } }] });
});

const remove = (more: object): object => ({ op: "delete", root: "elements", ids: ["a", "g"], ...more });

test("[DECK-12] a delete takes the hash of each thing that it removes, as it is now, or force", () => {
  const slide = grouped();
  const { a, g } = readingOf(slide).hashes;

  expect([refused(slide, remove({})), refused(slide, remove({ ifHash: [a] }))]).toStrictEqual(
    Array.from({ length: 2 }, () => invalid("guard_missing", "A delete takes the hash of each thing as ifHash, in the order of ids, or force: true.")),
  );
  expect(refused(slide, remove({ ifHash: [a, "00000000"] }))).toStrictEqual({ error: "Conflict", code: "guard_mismatch", message: `g changed since it was read: its hash is ${String(g)}, not 00000000. Read it again.` });
  agentDoes(slide, remove({ ifHash: [a, g] }), { op: "delete", root: "elements", ids: ["d"], force: true });
  expect(shape(slide)).toBe("");
  expect(refused(slide, remove({ force: true }))).toStrictEqual({ error: "Conflict", code: "target_none", message: "There is no a any more. Nothing is there." });
});

const REFUSALS: [string, { op: object; refusal: object }][] = [
  ["a target that is not there", { op: { op: "move", root: "elements", ids: ["x"], at: { side: "end" } }, refusal: { error: "Conflict", code: "target_none", message: "There is no x. There are: a, b, c, d, g." } }],
  ["a place beside what is not there", { op: insertAfter("x"), refusal: { error: "Conflict", code: "target_none", message: "There is no x. There are: a, b, c, d, g." } }],
  ["a place in itself", { op: { op: "move", root: "elements", ids: ["a", "g"], at: { side: "end", in: "g" } }, refusal: invalid("parent_cycle", "g cannot go beside itself or into what it holds. Name a place outside it.") }],
  ["a place in what it holds", { op: { op: "move", root: "elements", ids: ["g"], at: { side: "after", of: "b" } }, refusal: invalid("parent_cycle", "g cannot go beside itself or into what it holds. Name a place outside it.") }],
  ["a parent that holds nothing", { op: { op: "move", root: "elements", ids: ["d"], at: { side: "end", in: "a" } }, refusal: invalid("parent_unfit", "a is a text and holds no text. A text stands in none or in: group, shape.") }],
  ["a new thing that holds nothing", { op: insert(thing("n", { holds: [thing("m", { kind: "line" })] })), refusal: invalid("parent_unfit", "n is a text and holds no line. A line stands in none or in: group, shape.") }],
  ["a kind that there is not", { op: insert(thing("n", { kind: "image" })), refusal: invalid("kind_unknown", "elements has no image. There are: text, group, picture, video, shape, line, chart, drawing, frame.") }],
  ["an id that is there", { op: insert(thing("a")), refusal: invalid("id_taken", "a is the id of something that is or was there. Choose another, or leave it out to get a free one.") }],
  ["an id that is given twice", { op: insert(thing("n"), thing("n")), refusal: invalid("id_taken", "n is the id of something that is or was there. Choose another, or leave it out to get a free one.") }],
  ["an id that is none", { op: insert(thing("a/b")), refusal: invalid("op_form", '"a/b" is no id: an id is 1 to 128 letters, digits, _ and -.') }],
  ["a value that no look has", { op: { op: "set", root: "elements", id: "a", set: { "font-weight": "heavy" } }, refusal: invalid("style_value", saying(/^a: font-weight is "heavy", and takes .*400/u)) }],
  ["an attribute of another kind", { op: { op: "set", root: "elements", id: "a", set: { mark: "bar" } }, refusal: invalid("attribute_unknown", saying(/^a: There is no mark here\. There are: tag, step, .*font-size/u)) }],
  ["a name that is nearly one", { op: { op: "set", root: "elements", id: "a", set: { "font-s": null } }, refusal: invalid("attribute_unknown", "a: There is no font-s here. There are: font-size, font-style.") }],
  ["a place that is set", { op: { op: "set", root: "elements", id: "a", set: { place: null } }, refusal: invalid("attribute_unknown", saying(/There is no place here/u)) }],
  ["a style that is named as false", { op: { op: "set", root: "slide", set: { "class/s1": false } }, refusal: invalid("attribute_value", "class/s1 is false, and takes true.") }],
  ["a set that names no thing", { op: { op: "set", root: "elements", set: {} }, refusal: invalid("op_form", "A set in elements names the id of what it sets.") }],
  ["a root that there is not", { op: { op: "set", root: "words", set: { a: 1 } }, refusal: invalid("op_form", "set has no root words. There are: elements, slide.") }],
  ["a root that holds no things", { op: { op: "delete", root: "slide", ids: [] }, refusal: invalid("op_form", "delete has no root slide. There are: elements.") }],
  ["an op of another form", { op: { op: "set", root: "elements", id: 3, set: {} }, refusal: invalid("op_form", saying(/^0\.id: /u)) }],
  ["an op that there is not", { op: { op: "paint" }, refusal: invalid("op_form", saying(/^0\.op: /u)) }],
];

test.each(REFUSALS)("[DECK-17] %s is refused, with what there is", (_name, { op, refusal }) => {
  const slide = grouped();

  expect(refused(slide, op)).toStrictEqual(refusal);
  expect(shape(slide)).toBe("a g(b c) d");
});

test("[DECK-17] what is no list of ops is refused", () => {
  expect(refusalOf(SLIDES.model.edit(kept(), asking("draw")))).toMatchObject({ code: "op_form", message: saying(/^ops: /u) });
});

test("[DECK-17] a target that is not there among many is refused with the first of them", () => {
  const slide = slideWith(...Array.from({ length: 35 }, (_each, at) => thing(`t${String(at + 10)}`)));

  expect(refused(slide, { op: "set", root: "elements", id: "x", set: {} })).toMatchObject({ message: saying(/^There is no x\. There are: t10, (?:t\d\d, ){28}t39\.$/u) });
});

test("[DECK-10] a thing alone in another has as much room before it as after it", () => {
  const slide = slideWith(thing("g", { kind: "group", holds: [thing("b")] }));

  expect(entriesOf(slide, "elements")["b/place"]).toStrictEqual({ parent: "g", order: saying(/^U/u) });
});

test("[LIVE-3] parts that the model never made are a defect, and no refusal", () => {
  expect(() => SLIDES.model.edit({ session: "s", parts: [Uint8Array.of(9, 9)] }, asking([]))).toThrow(Error);
});

const chain = (length: number): object => Array.from({ length }).reduce<object>((held) => ({ kind: "group", holds: [held] }), { kind: "group", id: "end" });

test("[DECK-19] things stand at most 64 deep in each other, however they get there", () => {
  const slide = { ...kept(), of: { ...SLIDES, ...createSlideDocument({ maxElements: 100 }) } };
  const ask = (op: object): unknown => refusalOf(slide.of.model.edit(slide, asking([op])));
  const deep = { error: "LimitExceeded", code: "limit", message: "n would be more than 64 deep in others. Put it in one that is less deep." };
  const answers = [chain(63), chain(64), chain(64_000)].map((things) => ask(insert(things)));
  agentDoes(slide, insert(chain(62)), insert(thing("m", { kind: "group" }), thing("n")));
  const [first, second] = [personPuts(slide, { "m/place": { parent: "end", order: "V" } }), personPuts(slide, { "n/place": { parent: "m", order: "V" } })];
  merging(slide, first);

  expect(answers).toStrictEqual(["done", { ...deep, message: "end would be more than 64 deep in others. Put it in one that is less deep." }, { ...deep, message: "Things may be 64 deep in each other, and these are deeper." }]);
  expect(refusalOf(slide.of.model.merge(slide, second))).toStrictEqual(deep);
});

const texts = (count: number): object[] => Array.from({ length: count }, () => ({ kind: "text" }));

test("[DECK-19] a slide holds as many elements as its host lets it, and one that has more than that can still lose some", () => {
  const slide = slideWith(thing("a"), ...texts(39));
  const [more, less] = [personPuts(slide, { "n/kind": "text", "n/place": { order: "V" } }), personPuts(slide, { "a/gone": true })];
  const smaller = createSlideDocument({ maxElements: 4 }).model;

  expect(refused(slide, insert(...texts(2)))).toStrictEqual({ error: "LimitExceeded", code: "limit", message: "elements would hold 42 and may hold 40: 2 too many." });
  expect(refused(slide, { op: "delete", root: "elements", ids: ["a"], force: true }, insert(...texts(1)))).toBe("done");
  expect(refusalOf(SLIDES.model.merge(slide, more))).toMatchObject({ code: "limit" });
  expect([less, personPuts(slide, { "a/color": "#112233" })].map((update) => refusalOf(smaller.merge(slide, update)))).toStrictEqual(["done", "done"]);
});

const nested = (deep: number): object => (deep === 0 ? { kind: "text" } : { kind: "group", holds: [nested(deep - 1)] });

test("[DECK-70] things from elsewhere are read when each has the form of a thing, and else none of them is", () => {
  const things = [{ id: "a", kind: "group", set: { left: "1px" }, holds: [{ kind: "text" }] }];
  const others = [undefined, "a", {}, [{ id: "a" }], [{ kind: "text", style: {} }], [{ kind: "group", holds: [{}] }], [nested(500)]];

  expect(thingsFrom(structuredClone(things))).toStrictEqual(things);
  expect(thingsFrom([nested(20)])).toStrictEqual([nested(20)]);
  expect(others.map(thingsFrom)).toStrictEqual(Array.from(others, () => void 0));
});

test("[DECK-70] an element is inserted again as it was, with all that it holds", () => {
  const slide = slideWith(thing("g", { kind: "group", set: { left: "1px", "class/aa": true, locked: true }, holds: [{ id: "b", kind: "text", set: { tag: "p" } }] }));
  const { elements } = readingOf(slide).slide;
  const copy = slideWith(...elements.map(thingOf));

  expect(elements[0]?.classes).toStrictEqual(["aa"]);
  expect(readingOf(copy).slide).toStrictEqual(readingOf(slide).slide);
});

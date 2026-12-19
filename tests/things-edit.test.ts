import { expect, test } from "vitest";
import { agentDoes, entriesOf, insertAt, invalid, merging, type Open, personPuts, readingOf, saying, thing } from "./support/things-live.ts";
import { kept, MAX_UPDATE_BYTES, refusalOf } from "./support/prose-live.ts";
import { grouped, shape, sheetsOf, sheetWith, SHEETS } from "./support/sheets.ts";

const withEdit = (edit: unknown): { edit: unknown; maxUpdateBytes: number } => ({ edit, maxUpdateBytes: MAX_UPDATE_BYTES });

const refused = (sheet: Open<unknown>, ...ops: unknown[]): unknown => refusalOf(SHEETS.model.edit(sheet, withEdit(ops)));

const insert = (...things: object[]): object => insertAt("elements", ...things);

const insertAfter = (of: string): object => ({ op: "insert", root: "elements", things: [thing("n")], at: { side: "after", of } });

test("[THING-1] an insert makes things with all that they hold, in order, and gives an id to each that has none", () => {
  const sheet = { ...kept(), of: SHEETS };
  const holds = [{ kind: "text", set: { tag: "h1", color: "#112233" } }, { kind: "shape", holds: [{ kind: "line" }, { kind: "text" }, { kind: "line" }] }];
  const answer = SHEETS.model.edit(sheet, withEdit([insert({ kind: "group", holds }, { kind: "text" })]));
  agentDoes(sheet, insert({ kind: "group", holds }, { kind: "text" }));
  const { elements } = readingOf(sheet);

  expect(elements).toMatchObject([
    { kind: "group", children: [{ kind: "text", set: { tag: "h1", color: "#112233" } }, { kind: "shape", children: [{ kind: "line" }, { kind: "text" }, { kind: "line" }] }] },
    { kind: "text", children: [] },
  ]);
  expect(answer).toMatchObject({ ok: true, value: { answer: readingOf(sheet), change: { notices: [] } } });
  expect(Object.keys(readingOf(sheet).hashes).filter((id) => /^[a-z][a-z2-9]{4}$/u.test(id))).toHaveLength(7);
});

test("[THING-1] an op builds on those before it, and an edit that changes nothing is none", () => {
  const sheet = grouped();
  agentDoes(sheet, insertAfter("a"), { op: "move", root: "elements", ids: ["d"], at: { side: "before", of: "n" } }, { op: "set", root: "elements", id: "n", set: { top: "1px", left: "1px" } }, { op: "set", root: "elements", id: "n", set: { left: null } });

  expect(shape(sheet)).toBe("a d n g(b c)");
  expect(readingOf(sheet).elements[2]?.set).toStrictEqual({ top: "1px" });
  expect(agentDoes(sheet, { op: "set", root: "elements", id: "n", set: { top: "1px", left: null } }, { op: "set", root: "sheet", set: { width: null } })).toBeNull();
});

test("[THING-1] a number that is set to another is the other", () => {
  const sheet = sheetWith(thing("a", { set: { step: 1 } }));
  agentDoes(sheet, { op: "set", root: "elements", id: "a", set: { step: 2 } });

  expect(readingOf(sheet).elements[0]?.set).toStrictEqual({ step: 2 });
});

const remove = (more: object): object => ({ op: "delete", root: "elements", ids: ["a", "g"], ...more });

test("[THING-4] a delete takes the hash of each thing that it removes, as it is now, or force", () => {
  const sheet = grouped();
  const { a, g } = readingOf(sheet).hashes;

  expect([refused(sheet, remove({})), refused(sheet, remove({ ifHash: [a] }))]).toStrictEqual(
    Array.from({ length: 2 }, () => invalid("guard_missing", "A delete takes the hash of each thing as ifHash, in the order of ids: the 8 digits after its id where it is read. Or force: true, for what you just made.")),
  );
  expect(refused(sheet, remove({ ifHash: [a, "00000000"] }))).toStrictEqual({ error: "Conflict", code: "guard_mismatch", message: `g changed since it was read: its hash is ${String(g)}, not 00000000. Read it again.` });
  agentDoes(sheet, remove({ ifHash: [a, g] }), { op: "delete", root: "elements", ids: ["d"], force: true });
  expect(shape(sheet)).toBe("");
  expect(refused(sheet, remove({ force: true }))).toStrictEqual({ error: "Conflict", code: "target_none", message: "There is no a any more. Nothing is there." });
});

const REFUSALS: [string, { op: object; refusal: object }][] = [
  ["a target that is not there", { op: { op: "move", root: "elements", ids: ["x"], at: { side: "end" } }, refusal: { error: "Conflict", code: "target_none", message: "There is no x. There are: a, b, c, d, g." } }],
  ["a place beside what is not there", { op: insertAfter("x"), refusal: { error: "Conflict", code: "target_none", message: "There is no x. There are: a, b, c, d, g." } }],
  ["a place in itself", { op: { op: "move", root: "elements", ids: ["a", "g"], at: { side: "end", in: "g" } }, refusal: invalid("parent_cycle", "g cannot go beside itself or into what it holds. Name a place outside it.") }],
  ["a place in what it holds", { op: { op: "move", root: "elements", ids: ["g"], at: { side: "after", of: "b" } }, refusal: invalid("parent_cycle", "g cannot go beside itself or into what it holds. Name a place outside it.") }],
  ["a parent that holds nothing", { op: { op: "move", root: "elements", ids: ["d"], at: { side: "end", in: "a" } }, refusal: invalid("parent_unfit", "a is a text and holds no text. A text stands in none or in: group, shape.") }],
  ["a new thing that holds nothing", { op: insert(thing("n", { holds: [thing("m", { kind: "line" })] })), refusal: invalid("parent_unfit", "n is a text and holds no line. A line stands in none or in: group, shape.") }],
  ["a kind that there is not", { op: insert(thing("n", { kind: "image" })), refusal: invalid("kind_unknown", "elements has no image. There are: text, group, shape, line.") }],
  ["an id that is there", { op: insert(thing("a")), refusal: invalid("id_taken", "a is the id of something that is or was there. Choose another, or leave it out to get a free one.") }],
  ["an id that is given twice", { op: insert(thing("n"), thing("n")), refusal: invalid("id_taken", "n is the id of something that is or was there. Choose another, or leave it out to get a free one.") }],
  ["an id that is none", { op: insert(thing("a/b")), refusal: invalid("op_form", '"a/b" is no id: an id is 1 to 128 letters, digits, _ and -.') }],
  ["a value that may not be", { op: { op: "set", root: "elements", id: "a", set: { color: "red" } }, refusal: invalid("style_value", 'a: color is "red", and takes a colour such as #112233.') }],
  ["an attribute of another kind", { op: { op: "set", root: "elements", id: "a", set: { mark: "bar" } }, refusal: invalid("attribute_unknown", saying(/^a: There is no mark here\. There are: tag, step, pinned\./u)) }],
  ["a name that is nearly one", { op: { op: "set", root: "elements", id: "a", set: { ste: null } }, refusal: invalid("attribute_unknown", "a: There is no ste here. There are: step.") }],
  ["a place that is set", { op: { op: "set", root: "elements", id: "a", set: { place: null } }, refusal: invalid("attribute_unknown", saying(/There is no place here/u)) }],
  ["a value of the sheet that may not be", { op: { op: "set", root: "sheet", set: { pinned: false } }, refusal: invalid("attribute_value", "pinned is false, and takes true.") }],
  ["a set that names no thing", { op: { op: "set", root: "elements", set: {} }, refusal: invalid("op_form", "A set in elements names the id of what it sets.") }],
  ["a root that there is not", { op: { op: "set", root: "words", set: { a: 1 } }, refusal: invalid("op_form", "set has no root words. There are: elements, sheet.") }],
  ["a root that holds no things", { op: { op: "delete", root: "sheet", ids: [] }, refusal: invalid("op_form", "delete has no root sheet. There are: elements.") }],
  ["an op of another form", { op: { op: "set", root: "elements", id: 3, set: {} }, refusal: invalid("op_form", saying(/^0\.id: /u)) }],
  ["an op that there is not", { op: { op: "paint" }, refusal: invalid("op_form", saying(/^0\.op: /u)) }],
];

test.each(REFUSALS)("[THING-10] %s is refused, with what there is", (_name, { op, refusal }) => {
  const sheet = grouped();

  expect(refused(sheet, op)).toStrictEqual(refusal);
  expect(shape(sheet)).toBe("a g(b c) d");
});

test("[THING-10] what is no list of ops is refused", () => {
  expect(refusalOf(SHEETS.model.edit(kept(), withEdit("draw")))).toMatchObject({ code: "op_form", message: saying(/^ops: /u) });
});

test("[THING-10] a target that is not there among many is refused with the first of them", () => {
  const sheet = sheetWith(...Array.from({ length: 35 }, (_each, at) => thing(`t${String(at + 10)}`)));

  expect(refused(sheet, { op: "set", root: "elements", id: "x", set: {} })).toMatchObject({ message: saying(/^There is no x\. There are: t10, (?:t\d\d, ){28}t39\.$/u) });
});

test("[THING-2] a thing alone in another has as much room before it as after it", () => {
  const sheet = sheetWith(thing("g", { kind: "group", holds: [thing("b")] }));

  expect(entriesOf(sheet, "elements")["b/place"]).toStrictEqual({ parent: "g", order: saying(/^U/u) });
});

test("[LIVE-3] parts that the model never made are a defect, and no refusal", () => {
  expect(() => SHEETS.model.edit({ session: "s", parts: [Uint8Array.of(9, 9)] }, withEdit([]))).toThrow(Error);
});

const chain = (length: number): object => Array.from({ length }).reduce<object>((held) => ({ kind: "group", holds: [held] }), { kind: "group", id: "end" });

test("[THING-12] things stand at most 64 deep in each other, however they get there", () => {
  const sheet = { ...kept(), of: { ...SHEETS, ...sheetsOf(100) } };
  const ask = (op: object): unknown => refusalOf(sheet.of.model.edit(sheet, withEdit([op])));
  const deep = { error: "LimitExceeded", code: "limit", message: "n would be more than 64 deep in others. Put it in one that is less deep." };
  const answers = [chain(63), chain(64), chain(64_000)].map((things) => ask(insert(things)));
  agentDoes(sheet, insert(chain(62)), insert(thing("m", { kind: "group" }), thing("n")));
  const [first, second] = [personPuts(sheet, { "m/place": { parent: "end", order: "V" } }), personPuts(sheet, { "n/place": { parent: "m", order: "V" } })];
  merging(sheet, first);

  expect(answers).toStrictEqual(["done", { ...deep, message: "end would be more than 64 deep in others. Put it in one that is less deep." }, { ...deep, message: "Things may be 64 deep in each other, and these are deeper." }]);
  expect(refusalOf(sheet.of.model.merge(sheet, second))).toStrictEqual(deep);
});

const texts = (count: number): object[] => Array.from({ length: count }, () => ({ kind: "text" }));

test("[THING-12] a sheet holds as many elements as its host lets it, and one that has more than that can still lose some", () => {
  const sheet = sheetWith(thing("a"), ...texts(39));
  const [more, less] = [personPuts(sheet, { "n/kind": "text", "n/place": { order: "V" } }), personPuts(sheet, { "a/gone": true })];
  const smaller = sheetsOf(4).model;

  expect(refused(sheet, insert(...texts(2)))).toStrictEqual({ error: "LimitExceeded", code: "limit", message: "elements would hold 42 and may hold 40: delete 2, or add as many fewer." });
  expect(refused(sheet, { op: "delete", root: "elements", ids: ["a"], force: true }, insert(...texts(1)))).toBe("done");
  expect(refusalOf(SHEETS.model.merge(sheet, more))).toMatchObject({ code: "limit" });
  expect([less, personPuts(sheet, { "a/color": "#112233" })].map((update) => refusalOf(smaller.merge(sheet, update)))).toStrictEqual(["done", "done"]);
});

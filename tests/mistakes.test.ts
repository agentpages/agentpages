import { alike, either, listed, pathText, quoted, received, TOOL_SCHEMAS, type ToolName, validate } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { HTML, op, PAGE } from "./support/store.ts";

const TYPE = { typeId: "deck", title: "Deck", description: "", guides: {}, collections: {}, exports: {}, opId: op(1), baseVersion: 0, content: { html: HTML } };

const CHANGE = { pageId: PAGE, opId: op(1) };

const letters = (count: number): string => "a".repeat(count);

const numbered = (count: number): string[] => Array.from({ length: count }, (_, n) => `n${n}`);

test("[ERR-3] a message repeats a text whole up to 60 characters, and the start of a longer one with its length", () => {
  expect(received(letters(60))).toBe(`the text "${letters(60)}"`);
  expect(received(letters(61))).toBe(`the text "${letters(60)}…", which has 61 characters`);
  expect([quoted(letters(60)), quoted(letters(61))]).toStrictEqual([`"${letters(60)}"`, `"${letters(60)}…"`]);
  expect([received({ [letters(60)]: 1 }), received({ [letters(61)]: 1 })]).toStrictEqual([`an object with ${letters(60)}`, `an object with ${letters(60)}…`]);
});

test("[ERR-3] a message names up to 20 of several names, and says how many more there are", () => {
  expect(listed(numbered(20))).toBe(numbered(20).join(", "));
  expect(listed(numbered(23))).toBe(`${numbered(20).join(", ")} and 3 more`);
  expect([either([]), either(["a"]), either(["a", "b"]), either(["a", "b", "c"])]).toStrictEqual(["", "a", "a or b", "a, b or c"]);
});

test("[ERR-3] the names most like one are those with the fewest slips, at most three", () => {
  const cases: [string[], string, string[]][] = [
    [["state", "taste"], "State", ["state"]],
    [["masse", "maße"], "Masse", ["masse"]],
    [["h1", "h2"], "H-2", ["h2"]],
    [["type"], "typeId", ["type"]],
    [["type", "typeid"], "typeId", ["typeid"]],
    [["form"], "from", ["form"]],
    [["id"], "index", []],
    [["b"], "a", []],
    [["tag1", "tag2", "tag3", "tag4"], "tag", ["tag1", "tag2", "tag3"]],
  ];

  expect(cases.map(([names, wanted]) => alike(names, wanted))).toStrictEqual(cases.map(([, , found]) => found));
});

const ACCESS = 'must be "private", "link-read" or "link-write", not';

const LEAST_TYPE = '{ "typeId": "…", "title": "…", "description": "…", "collections": {}, "exports": {}, "opId": "…", "baseVersion": 0, "guides": {}, "content": { "html": "…" } }';

const BY_THEMSELVES = "there is no such field. Send the fields that are in it by themselves.";

const FIELDS_OF_GET = "there is no such field. The fields are pageId, version?.";

const access = (wanted: unknown): unknown => ({ ...CHANGE, access: wanted });

const deleting = (fields: object): unknown => ({ ...CHANGE, ops: [{ op: "delete", ...fields }] });

type Wrong = [tool: ToolName, input: unknown, at: string, words: string];

const said = ([tool, input]: Wrong): unknown[] => {
  const checked = validate<unknown>(TOOL_SCHEMAS[tool].params, input);
  return checked.ok ? [] : checked.issues.map(({ path = [], message }) => [pathText(path), message]);
};

/** Wrong calls, each with the place that is wrong and all that is said of it. */
const WRONG: Wrong[] = [
  ["pages_get", { params: { pageId: PAGE } }, "params", BY_THEMSELVES],
  ["pages_get", { arguments: { pageId: PAGE } }, "arguments", BY_THEMSELVES],
  ["pages_get", { args: { pageId: PAGE } }, "args", BY_THEMSELVES],
  ["pages_get", { input: { pageId: PAGE } }, "input", BY_THEMSELVES],
  ["pages_get", { params: { version: 1 }, pageId: PAGE }, "params", FIELDS_OF_GET],
  ["pages_get", { params: 1, pageId: PAGE }, "params", FIELDS_OF_GET],
  ["pages_set_access", access("link-raed"), "access", `${ACCESS} the text "link-raed". Did you mean "link-read"?`],
  ["pages_set_access", access("public"), "access", `${ACCESS} the text "public".`],
  ["pages_set_access", access(7), "access", `${ACCESS} 7.`],
  ["pages_set_access", { ...CHANGE, access: undefined }, "access", `${ACCESS} undefined.`],
  ["types_publish", { ...TYPE, guides: ' {"filling": ""}' }, "guides", "must be a JSON object, not a text that holds JSON. Send the JSON itself."],
  ["types_publish", { ...TYPE, guides: "see [1]" }, "guides", 'must be a JSON object, not the text "see [1]".'],
  ["types_publish", { ...TYPE, guides: "see[1]" }, "guides", 'must be a JSON object, not the text "see[1]".'],
  ["types_publish", { ...TYPE, typeId: "{a}" }, "typeId", 'must be 1 to 128 letters, digits, _ or -, not the text "{a}".'],
  ["types_publish", { ...TYPE, exports: { word: { title: "Word", mimeType: "a/b", extension: 7 } } }, "exports.word.extension", "must be text, not 7."],
  ["types_publish", null, "", `must be ${LEAST_TYPE}, not null.`],
  ["pages_list", null, "", "must be {}, not null."],
  ["pages_publish", { ...CHANGE, baseVersion: 0, title: "Plan", content: { kind: "html", html: HTML, permissions: { camera: { on: true } } } }, "content.permissions.camera.on", "there is no such field. Send an empty object, {}."],
  ["doc_edit", deleting({ target: { root: true }, force: "yes" }), "ops[0].force", 'must be true or false, not the text "yes".'],
  ["doc_edit", deleting({ target: { block: ["a"] } }), "ops[0].target.block", "there is no such field. Did you mean blocks?"],
  ["doc_edit", deleting({ target: { root: 1 } }), "ops[0].target.root", "must be true, not 1."],
  ["comments_start", { ...CHANGE, body: "Friday?", anchor: { chars: "a.1" } }, "anchor.chars", 'must be a list of two ids of letters, not the text "a.1".'],
];

test("[STORE-9] [ERR-3] a wrong call is told each place that is wrong and what to send there", () => {
  expect(WRONG.map(said)).toStrictEqual(WRONG.map(([, , at, words]) => [[at, words]]));
});

import type { ThingOp } from "@agentpages/deck";
import { expect, test } from "vitest";
import { DECKS, asking } from "./support/deck-live.ts";
import { agentDoes, insertAt, invalid, merging, type Open, opened, personDoes, personWrites, readingOf, restoring, saying, thing } from "./support/things-live.ts";
import { kept, refusalOf } from "./support/prose-live.ts";
import { AGENT } from "./support/prose.ts";

type Deck = Open<ReturnType<typeof DECKS.read>>;

const deck = (): Deck => ({ ...kept(), of: DECKS });

const put = (root: string, set: Record<string, unknown>): ThingOp => ({ op: "set", root, set });

const style = (id: string, set: Record<string, unknown>): object => thing(id, { kind: "style", set });

const HASH = saying(/^[0-9a-f]{8}$/u);

const EMPTY = { attributes: {}, theme: { colors: {}, fonts: {}, kinds: {}, styles: [] }, layouts: {}, outline: [], hashes: { outline: {}, styles: {} } };

test("[THING-1] a deck reads as its title, its size, its cover, its theme and its slides in order", () => {
  const page = deck();
  expect(DECKS.model.read(page, {})).toStrictEqual({ ok: true, value: EMPTY });
  agentDoes(
    page,
    put("deck", { title: "Plan", size: "4:3", cover: "s1" }),
    put("tokens", { ink: { color: "#112233" }, body: { font: "Inter" } }),
    put("kinds", { "h1/font-size": "72px", "h1/color": "var(--ink)", "p/font-size": "28px" }),
    insertAt("styles", style("k1", { name: "card", color: "#ffffff" })),
    insertAt("outline", thing("s1", { kind: "slide" }), thing("c1", { kind: "section", set: { title: "Why" }, holds: [thing("s2", { kind: "slide", set: { skipped: true } })] })),
  );

  expect(readingOf(page)).toStrictEqual({
    layouts: {},
    attributes: { title: "Plan", size: "4:3", cover: "s1" },
    theme: { colors: { ink: "#112233" }, fonts: { body: "Inter" }, kinds: { h1: { "font-size": "72px", color: "var(--ink)" }, p: { "font-size": "28px" } }, styles: [{ id: "k1", name: "card", style: { color: "#ffffff" } }] },
    outline: [{ kind: "slide", id: "s1" }, { kind: "section", id: "c1", title: "Why", slides: [{ kind: "slide", id: "s2", skipped: true }] }],
    hashes: { outline: { s1: HASH, c1: HASH, s2: HASH }, styles: { k1: HASH } },
  });
});

const refused = (op: object): unknown => refusalOf(DECKS.model.edit(deck(), asking([op])));

test.each<[object, unknown]>([
  [put("words", { a: 1 }), invalid("op_form", "set has no root words. There are: outline, styles, deck, tokens, kinds, layouts.")],
  [put("deck", { size: "1:1" }), invalid("attribute_value", 'size is "1:1", and takes 16:9, 4:3.')],
  [put("deck", { cover: "a b" }), invalid("attribute_value", 'cover is "a b", and takes 1 to 128 letters, digits, _ and -.')],
  [put("deck", { theme: "dark" }), invalid("attribute_unknown", "There is no theme here. There are: title, size, cover.")],
  [put("tokens", { "a b": { color: "#112233" } }), invalid("attribute_unknown", "There is no a b here. There are: names of 1 to 64 letters, digits, _ and -.")],
  [put("tokens", { ink: "#112233" }), invalid("attribute_value", saying(/^ink is "#112233", and takes \{"color"/u))],
  [put("kinds", { "h1/size": "72px" }), invalid("style_unknown", saying(/^There is no size here/u))],
  [put("kinds", { "h1/font-size": "big" }), invalid("style_value", saying(/^font-size is "big"/u))],
  [put("kinds", { "p/font-size": null }), "done"],
  [put("kinds", { "h9/font-size": "72px" }), invalid("attribute_unknown", saying(/^There is no h9\/font-size here\. There are: slide\/font-size, h1\/font-size/u))],
  [insertAt("styles", style("k1", { name: "2 cards" })), invalid("attribute_value", 'k1: name is "2 cards", and takes a letter or _, and then up to 63 letters, digits, _ and -.')],
  [insertAt("styles", style("k1", { nam: "card" })), invalid("attribute_unknown", "k1: There is no nam here. There are: name.")],
  [insertAt("styles", style("k1", { "class/k2": true })), invalid("attribute_unknown", saying(/^k1: There is no class\/k2 here\. There are: name, position/u))],
  [insertAt("outline", thing("c1", { kind: "section", holds: [thing("c2", { kind: "section" })] })), invalid("parent_unfit", "c1 is a section and holds no section. A section stands in nothing.")],
  [insertAt("outline", thing("s1", { kind: "slide", holds: [thing("s2", { kind: "slide" })] })), invalid("parent_unfit", "s1 is a slide and holds no slide. A slide stands in none or in: section.")],
  [insertAt("outline", thing("c1", { kind: "section", set: { title: "" } })), invalid("attribute_value", 'c1: title is "", and takes 1 to 255 characters.')],
  [insertAt("outline", thing("s1", { kind: "slide", set: { title: "x" } })), invalid("attribute_unknown", "s1: There is no title here. There are: skipped.")],
])("[THING-10] a deck refuses %j and says what it takes", (op, refusal) => {
  expect(refused(op)).toStrictEqual(refusal);
});

const names = (page: Deck): string[] => readingOf(page).theme.styles.map(({ name }) => name);

test("[DECK-23] styles of one name read with different names, and the first keeps its own", () => {
  const page = deck();
  const both = ["k1", "k2"].map((id) => personDoes(page, { op: "insert", root: "styles", things: [{ id, kind: "style", set: { name: "card" } }], at: { side: "end" } }));
  merging(page, ...both);
  const two = names(page);
  agentDoes(page, insertAt("styles", style("k3", { name: "card" }), style("k4", { name: "card-2" })));

  expect([two, names(page)]).toStrictEqual([["card", "card-2"], ["card", "card-3", "card-4", "card-2"]]);
});

test("[DECK-23] a style that has no name reads as style", () => {
  const page = deck();
  agentDoes(page, insertAt("styles", style("k1", {}), style("k2", { name: "style" })));

  expect(names(page)).toStrictEqual(["style", "style-2"]);
});

test("[THING-1] an entry that says nothing that it may is not read, and can be written anew", () => {
  const yjs = opened(deck());
  yjs.getMap("tokens").set("ink", null);
  const before = DECKS.read(yjs);
  const edited = DECKS.edit(yjs, { ops: [put("tokens", { ink: { color: "#112233" } })], random: () => 0 });

  expect([before, edited.ok, DECKS.read(yjs).theme.colors]).toStrictEqual([EMPTY, true, { ink: "#112233" }]);
});

test("[THING-6] slides of a section that is deleted while another person adds one to it stay in the deck", () => {
  const page = deck();
  agentDoes(page, insertAt("outline", thing("c1", { kind: "section" }), thing("s1", { kind: "slide" })));
  const updates = [
    personDoes(page, { op: "delete", root: "outline", ids: ["c1"], force: true }),
    personDoes(page, { op: "insert", root: "outline", things: [{ id: "s2", kind: "slide" }], at: { side: "end", in: "c1" } }),
  ];
  merging(page, ...updates);

  expect(readingOf(page).outline).toStrictEqual([{ kind: "slide", id: "s2" }, { kind: "slide", id: "s1" }]);
});

test("[THING-9] a restore of a deck brings back its theme and its order", () => {
  const page = deck();
  agentDoes(page, put("tokens", { ink: { color: "#112233" } }), insertAt("outline", thing("s1", { kind: "slide" })));
  const before = readingOf(page);
  agentDoes(page, put("tokens", { ink: { color: "#ffffff" }, more: { color: "#000000" } }), put("deck", { title: "Plan" }), { op: "delete", root: "outline", ids: ["s1"], force: true });
  restoring(page, 1);

  expect(readingOf(page)).toStrictEqual(before);
});

test("[THING-12] a deck and a theme hold as many slides and styles as their host lets them", () => {
  const styles = Array.from({ length: 5 }, (_each, at) => style(`k${String(at)}`, {}));
  const slides = Array.from({ length: 7 }, (_each, at) => thing(`s${String(at)}`, { kind: "slide" }));

  expect([refused(insertAt("styles", ...styles)), refused(insertAt("outline", ...slides))]).toMatchObject([
    { error: "LimitExceeded", message: "styles would hold 5 and may hold 4: delete 1, or add as many fewer." },
    { error: "LimitExceeded", message: "outline would hold 7 and may hold 6: delete 1, or add as many fewer." },
  ]);
  expect([refused(insertAt("styles", ...styles.slice(1))), refused(insertAt("outline", ...slides.slice(1)))]).toStrictEqual(["done", "done"]);
});

test("[THING-10] what a person writes into a deck is checked as what an agent does", () => {
  const page = deck();
  const writes = [{ deck: { size: "1:1" } }, { tokens: { ink: { colour: "#112233" } } }, { styles: { "k1/kind": "look" } }, { outline: { "s1/kind": "style" } }];

  expect(writes.map((written) => refusalOf(DECKS.model.merge(page, { update: personWrites(page, written), by: AGENT })))).toMatchObject([
    { code: "attribute_value", message: 'deck: size is "1:1", and takes 16:9, 4:3.' },
    { code: "attribute_value", message: saying(/^tokens: ink is \{"colour":"#112233"\}, and takes \{"color"/u) },
    { code: "attribute_value", message: 'styles k1: kind is "look", and takes style.' },
    { code: "attribute_value", message: 'outline s1: kind is "style", and takes slide, section.' },
  ]);
});

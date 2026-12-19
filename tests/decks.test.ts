import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { agentOf, called, type Server, started } from "./support/app.ts";
import { commitIn, doing, noticesIn, opening, sent } from "./support/deck-person.ts";
import { type AgentDeck, elementOf, idsOn, newDeck, orderIn, PILOT, slideOf, slides, themeOf } from "./support/deck-tools.ts";
import { wordsOf } from "./support/slides.ts";
import { DECK_PORTS, WITH_DECKS } from "./support/stored-deck.ts";
import { ALICE, inTurn, op, PAGE, resultOf, uuid, world } from "./support/store.ts";

const LAYOUTS = "@layouts title(title, subtitle) section(title, subtitle) title-body(title, body) two-columns(title, left, right) wide(title, main) numbers(title, first, first-is, second, second-is, third, third-is, fourth, fourth-is) big-number(number, label) picture-caption(picture, caption) quote(quote, by) closing(title, subtitle)";

test("[DECK-31] [DECK-32] [DECK-33] [DECK-34] [DECK-35] writes a deck in one call, whose ids are those that were sent, and reads it back", async () => {
  const deck = await newDeck();

  await expect(deck.reading({ kind: "outline" })).resolves.toStrictEqual({ seq: 0, text: `@deck {}\n${LAYOUTS}\nThe deck has no slides yet. Insert some at { "deck": true }.` });
  const { seq, notices, text } = await deck.edit(slides(PILOT));

  expect({ seq, notices }).toStrictEqual({ seq: 1, notices: [] });
  expect(text).toMatch(/^@theme changed\n@order s1 s2 s3\n@s1 [0-9a-f]{8} 2 elements "Kestrel pilot"\n@s2 [0-9a-f]{8} 5 elements "Six weeks"\n@s3 [0-9a-f]{8} 2 elements "Next"$/u);
  await expect(deck.read({ kind: "outline" })).resolves.toBe(`@deck {}\n${LAYOUTS}\n${text.split("\n").slice(2).join("\n")}`);
  await expect(slideOf(deck, "s1")).resolves.toBe('<section id="s1">\n  <h1 id="a" class="title">Kestrel pilot</h1>\n  <p id="b" class="caption">Spring</p>\n  <aside><p>Welcome all.</p></aside>\n</section>');
  await expect(themeOf(deck)).resolves.toContain("--accent:#cc3311");
});

test("[DECK-35] gives an id to each slide and element that was sent without one", async () => {
  const deck = await newDeck("<section><p>one</p></section><section><p>two</p></section>");
  const ids = await orderIn(deck);
  const elements = await inTurn(ids, (id) => idsOn(deck, id));

  expect(new Set([...ids, ...elements.flat()]).size).toBe(4);
  await expect(slideOf(deck, String(ids[1]))).resolves.toContain(">two</p>");
});

const slideNamed = (id: string): { html: string } => ({ html: `<section id="${id}"><p>${id}</p></section>` });

test("[DECK-34] adds slides before, after, first and last", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(
    { op: "insert", at: { slide: "s2" }, side: "before", content: slideNamed("n1") },
    { op: "insert", at: { slide: "s2" }, side: "after", content: slideNamed("n2") },
    { op: "insert", at: { deck: true }, side: "start", content: slideNamed("n3") },
    { op: "insert", at: { deck: true }, side: "end", content: slideNamed("n4") },
  );

  await expect(orderIn(deck)).resolves.toStrictEqual(["n3", "s1", "n1", "s2", "n2", "s3", "n4"]);
});

test("[DECK-34] [DECK-40] adds elements beside another, in a group, and to a slide, with the classes of the deck", async () => {
  const deck = await newDeck(PILOT);
  const { text } = await deck.edit(
    { op: "insert", at: { element: "c" }, side: "after", content: { html: '<p id="n1" class="caption">new</p><p id="n2">more</p>' } },
    { op: "insert", at: { element: "g" }, side: "start", content: { html: '<p id="n3">first</p>' } },
    { op: "insert", at: { element: "n3" }, side: "before", content: { html: '<p id="n4">zero</p>' } },
    { op: "insert", at: { slide: "s2" }, side: "end", content: { html: '<p id="n5">last</p>' } },
  );

  await expect(idsOn(deck, "s2")).resolves.toStrictEqual(["c", "n1", "n2", "d", "g", "n4", "n3", "e", "f", "n5"]);
  await expect(elementOf(deck, "n1")).resolves.toBe('<p id="n1" class="caption">new</p>');
  expect(text.split("\n").map((line) => line.split(" ")[0])).toStrictEqual(["@s2", "@n1", "@n2", "@g", "@n4", "@n3", "@n5"]);
});

test("[DECK-7] [DECK-36] writes a slide anew under its hash, in which what has the id of an element is that element", async () => {
  const deck = await newDeck(PILOT);
  const ifHash = await deck.hashOf({ slide: "s2" });
  const html =
    '<section><p id="d" style="color:#00ff00">Three teams</p><h1 id="c" class="title">Six weeks</h1><div id="w"><p id="f">two</p><p id="n">new</p></div></section><section id="s9"><p>more</p></section>';
  const { text } = await deck.edit({ op: "replace", target: { slide: "s2" }, ifHash, content: { html } });

  await expect(orderIn(deck)).resolves.toStrictEqual(["s1", "s2", "s9", "s3"]);
  await expect(idsOn(deck, "s2")).resolves.toStrictEqual(["d", "c", "w", "f", "n"]);
  await expect(elementOf(deck, "d")).resolves.toBe('<p id="d" style="color:#00ff00">Three teams</p>');
  expect(text).toMatch(/^@gone g$/mu);
  expect(text).toMatch(/^@gone e$/mu);
});

test("[DECK-36] [DECK-43] [DECK-44] a slide that is sent as it was read is the same, and one without its notes loses them with a notice", async () => {
  const deck = await newDeck(PILOT);
  const html = await slideOf(deck, "s1");

  await expect(deck.refused({ op: "replace", target: { slide: "s1" }, force: true, content: { html } })).resolves.toMatchObject({ code: "no_change" });
  const { notices } = await deck.edit({ op: "replace", target: { slide: "s1" }, force: true, content: { html: html.replace(/<aside>.*<\/aside>/u, "") } });
  expect(notices).toHaveLength(1);
  expect(notices[0]).toContain("notes of s1");
  await expect(slideOf(deck, "s1")).resolves.not.toContain("<aside>");
});

test("[DECK-36] writes an element anew, which keeps its id and its place when no other takes it", async () => {
  const deck = await newDeck(PILOT);
  const ifHash = await deck.hashOf({ element: "e" });
  await deck.edit({ op: "replace", target: { element: "e" }, ifHash, content: { html: '<p class="caption"><b>ONE</b></p><p id="n">and</p>' } });

  await expect(elementOf(deck, "e")).resolves.toContain("<b>ONE</b>");
  await expect(idsOn(deck, "s2")).resolves.toStrictEqual(["c", "d", "g", "e", "n", "f"]);
});

test("[DECK-36] turns a group inside out, and keeps every element", async () => {
  const deck = await newDeck('<section id="s"><div id="o"><div id="i"><p id="x">x</p></div><p id="y">y</p></div></section>');
  const html = '<section><div id="i"><p id="y">y</p><div id="o"><p id="x">x</p></div></div></section>';
  await deck.edit({ op: "replace", target: { slide: "s" }, force: true, content: { html } });

  await expect(idsOn(deck, "s")).resolves.toStrictEqual(["i", "y", "o", "x"]);
});

test("[DECK-34] [DECK-40] reorders slides in one op, in the order they are named", async () => {
  const deck = await newDeck(PILOT);
  const { text } = await deck.edit({ op: "move", target: { slides: ["s3", "s2"] }, to: { slide: "s1" }, side: "before" });

  expect(text).toBe("@order s3 s2 s1");
  await deck.edit({ op: "move", target: { slide: "s3" }, to: { deck: true }, side: "end" });
  await expect(orderIn(deck)).resolves.toStrictEqual(["s2", "s1", "s3"]);
});

/** The elements whose words each commit after one wrote. */
const heldWritten = async ({ server }: AgentDeck, since: number): Promise<string[][]> => {
  const result = await called(server, ["state_commits", { pageId: PAGE, scope: "page", since }]);
  const { commits } = resultOf(TOOL_SCHEMAS.state_commits.result, { kind: "result", result });
  return commits.map(({ changes }) => changes.filter(({ collection }) => collection === "words").map(({ id }) => id));
};

test("[DECK-100] [DECK-101] an agent writes only what it changes of what elements hold, and nothing of that for a move or a delete", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "insert", at: { element: "c" }, side: "after", content: { html: '<p id="n1">new</p><div id="n2"><p id="n3">in</p></div>' } });
  await deck.edit({ op: "replace", target: { slide: "s2" }, force: true, content: { html: '<section><h1 id="c">Six weeks</h1><p id="d">Three teams</p></section>' } });
  await deck.edit({ op: "move", target: { element: "d" }, to: { slide: "s3" }, side: "end" }, { op: "delete", target: { element: "a" }, force: true });

  await expect(heldWritten(deck, 1)).resolves.toStrictEqual([["n1", "n3"], ["d"], []]);
  await expect(elementOf(deck, "d")).resolves.toContain("Three teams");
});

test("[DECK-40] what changed since a commit names the element whose words are others, and no other", async () => {
  const deck = await newDeck(PILOT);
  await called(deck.server, ["state_commit", { pageId: PAGE, scope: "page", opId: op(50), ops: [wordsOf("d", { words: [{ text: "Three teams, " }] })] }]);

  await expect(deck.read({ kind: "since", seq: 1 })).resolves.toMatch(/^@s2 [0-9a-f]{8} .*\n@d [0-9a-f]{8} p "(?:Three teams, Two teams|Two teams Three teams,)"$/u);
});

test("[DECK-34] regroups elements, and paints one over another", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "move", target: { elements: ["c", "d"] }, to: { element: "g" }, side: "start" });
  await expect(idsOn(deck, "s2")).resolves.toStrictEqual(["g", "c", "d", "e", "f"]);
  await deck.edit({ op: "move", target: { element: "c" }, to: { element: "f" }, side: "after" }, { op: "move", target: { elements: ["f", "e"] }, to: { element: "g" }, side: "after" });
  await expect(idsOn(deck, "s2")).resolves.toStrictEqual(["g", "d", "c", "f", "e"]);
});

test("[DECK-37] [DECK-43] moves elements to another slide with all that they hold, and back under another id", async () => {
  const deck = await newDeck(PILOT);
  const { text } = await deck.edit({ op: "move", target: { elements: ["g", "c"] }, to: { element: "i" }, side: "before" });
  await expect(idsOn(deck, "s3")).resolves.toStrictEqual(["h", "g", "e", "f", "c", "i"]);
  await expect(elementOf(deck, "g")).resolves.toBe('<div id="g">\n  <p id="e">one</p>\n  <p id="f">two</p>\n</div>');
  expect(text).not.toContain("@gone");

  const { notices } = await deck.edit({ op: "move", target: { element: "c" }, to: { slide: "s2" }, side: "start" });
  const [first = ""] = await idsOn(deck, "s2");
  expect(first).not.toBe("c");
  expect(notices).toHaveLength(1);
  expect(notices[0]).toContain(first);
  await expect(elementOf(deck, first)).resolves.toBe(`<h1 id="${first}" class="title">Six weeks</h1>`);
});

test("[DECK-34] duplicates a slide with its notes, under new ids", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "copy", target: { slide: "s1" }, to: { slide: "s1" }, side: "after" });
  const [, copied = ""] = await orderIn(deck);
  const [one, other] = await inTurn(["s1", copied], (id) => slideOf(deck, id));

  expect(String(other).replaceAll(/ id="[^"]+"/gu, "")).toBe(String(one).replaceAll(/ id="[^"]+"/gu, ""));
  expect((await idsOn(deck, copied)).filter((id) => ["a", "b"].includes(id))).toStrictEqual([]);
});

test("[DECK-7] deletes slides and elements under their hashes", async () => {
  const deck = await newDeck(PILOT);
  const hashes = await inTurn([{ slide: "s1" }, { slide: "s3" }], deck.hashOf);
  const { text } = await deck.edit({ op: "delete", target: { slides: ["s1", "s3"] }, ifHash: hashes }, { op: "delete", target: { elements: ["g", "d"] }, force: true });

  expect(text.split("\n").filter((line) => line.startsWith("@gone")).toSorted()).toStrictEqual(["@gone d", "@gone e", "@gone f", "@gone g", "@gone s1", "@gone s3"]);
  await expect(orderIn(deck)).resolves.toStrictEqual(["s2"]);
  await expect(idsOn(deck, "s2")).resolves.toStrictEqual(["c"]);
});

test("[DECK-2] makes one commit of many ops over many slides, of which a later one names what an earlier one made", async () => {
  const deck = await newDeck(PILOT);
  const { seq } = await deck.edit(
    slides('<section id="n1"><p id="x">x</p></section>'),
    { op: "insert", at: { element: "x" }, side: "after", content: { html: '<p id="y">y</p>' } },
    { op: "set", target: { elements: ["y", "a", "c"] }, style: { color: "#ff0000" } },
    { op: "replace", target: { element: "x" }, content: { html: "<p>X</p>" } },
    { op: "move", target: { slide: "n1" }, to: { slide: "s1" }, side: "after" },
  );

  expect(seq).toBe(2);
  await expect(orderIn(deck)).resolves.toStrictEqual(["s1", "n1", "s2", "s3"]);
  await expect(slideOf(deck, "n1")).resolves.toBe('<section id="n1">\n  <p id="x">X</p>\n  <p id="y" style="color:#ff0000">y</p>\n</section>');
});

test("[DECK-2] does none of its ops when one cannot be done", async () => {
  const deck = await newDeck(PILOT);
  const before = await deck.reading({ kind: "outline" });
  const refusal = await deck.refused(
    slides('<section id="n1"><p>x</p></section>'),
    { op: "delete", target: { slide: "s1" }, force: true },
    { op: "move", target: { element: "none" }, to: { slide: "s2" }, side: "end" },
  );

  expect(refusal).toMatchObject({ error: "Conflict", code: "target_none", opIndex: 2 });
  await expect(deck.reading({ kind: "outline" })).resolves.toStrictEqual(before);
});

test("[DECK-31] makes an edit once however often it is sent", async () => {
  const deck = await newDeck(PILOT);
  const copy = { pageId: PAGE, opId: op(7), ops: [{ op: "copy", target: { slide: "s1" }, to: { deck: true }, side: "end" }] };
  const answers = await inTurn([copy, copy], (input) => called(deck.server, ["deck_edit", input]));

  expect(answers[1]).toStrictEqual(answers[0]);
  await expect(orderIn(deck)).resolves.toHaveLength(4);
});

/** The ops that the instructions of a server show an agent. */
const opsTold = async (server: Server): Promise<unknown> => {
  const [, ops = "null"] = /`deck_edit` with `ops: (.+?)`/u.exec(String((await agentOf(server)).getInstructions())) ?? [];
  return JSON.parse(ops);
};

test("[DECK-31] an agent that does just what the instructions of the server say makes a deck", async () => {
  const deck = await newDeck();
  const ops = await opsTold(deck.server);

  await expect(called(deck.server, ["deck_edit", { pageId: PAGE, opId: op(2), ops }])).resolves.toMatchObject({ seq: 1, notices: [] });
  await expect(orderIn(deck)).resolves.toHaveLength(1);
});

test("[DECK-1] a Store without the models of decks lists neither tool", async () => {
  const server = world();

  expect(server.tools.filter((name) => name.startsWith("deck_"))).toStrictEqual([]);
  await expect(server.call({ tool: "deck_read", input: {}, principal: ALICE })).resolves.toMatchObject({ kind: "unknown-method" });
});

test("[DECK-1] a Store that has the models of decks lists both tools, in few words", async () => {
  const { tools } = await (await agentOf(await started())).listTools();
  const bytes = new Map(tools.filter(({ name }) => name.startsWith("deck_")).map((tool) => [tool.name, JSON.stringify(tool).length]));

  expect([...bytes.keys()]).toStrictEqual(["deck_edit", "deck_read"]);
  expect(bytes.get("deck_edit")).toBeLessThan(8700);
  expect(bytes.get("deck_read")).toBeLessThan(2000);
});

test("[DECK-1] a Store that has the models of decks and nothing to edit them with does not start", () => {
  const { models, decks } = DECK_PORTS;
  const config = { capability: WITH_DECKS };

  expect(() => world({ ports: { models }, config })).toThrow(new RangeError("The Store has the models deck, slide and words, and no decks to edit them with."));
  expect(() => world({ ports: { models, decks }, config })).not.toThrow();
});

test("[LIVE-8] [THING-5] tells who restyles an element on a slide that it has left, and changes nothing that shows", async () => {
  const deck = await newDeck(PILOT);
  const person = await opening(deck, "s1");
  await deck.edit({ op: "move", target: { element: "b" }, to: { slide: "s3" }, side: "end" });
  doing(person, { ops: [{ op: "set", root: "elements", id: "b", set: { "letter-spacing": "4px" } }, { op: "set", root: "elements", id: "a", set: { opacity: "0.5" } }] });
  const notices = noticesIn(commitIn(await sent(deck, { copies: [person], opId: uuid(1) })));

  expect(notices).toStrictEqual([expect.stringMatching(/shows nowhere: b\.$/u)]);
  await expect(elementOf(deck, "a")).resolves.toContain("opacity:0.5");
  await expect(elementOf(deck, "b")).resolves.not.toContain("letter-spacing");
  doing(person, { ops: [{ op: "delete", root: "elements", ids: ["b"], force: true }] });
  expect(noticesIn(commitIn(await sent(deck, { copies: [person], opId: uuid(2) })))).toStrictEqual([]);
});

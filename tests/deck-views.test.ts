import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { newDeck, PILOT, slides } from "./support/deck-tools.ts";
import { PAGE } from "./support/store.ts";

const WEEK = 604_800_000;

test("[DECK-42] [SLIDE-35] shows a slide as a line for it and for each element right in it, and then its HTML", async () => {
  const deck = await newDeck(PILOT);
  const { seq, text } = await deck.reading({ kind: "slide", id: "s2" });

  expect(seq).toBe(1);
  expect(text).toMatch(/^@s2 [0-9a-f]{8} 5 elements "Six weeks"\n@c [0-9a-f]{8} h1 "Six weeks"\n@d [0-9a-f]{8} p "Two teams"\n@g [0-9a-f]{8} group of 2\n<section id="s2">/u);
});

test("[DECK-42] shows an element as a line for it and for each right in it, and then its HTML", async () => {
  const deck = await newDeck(PILOT);

  await expect(deck.read({ kind: "element", id: "g" })).resolves.toMatch(
    /^@g [0-9a-f]{8} group of 2\n@e [0-9a-f]{8} p "one"\n@f [0-9a-f]{8} p "two"\n<div id="g">\n {2}<p id="e">one<\/p>\n {2}<p id="f">two<\/p>\n<\/div>$/u,
  );
});

test("[DECK-42] finds words on slides and in notes, whatever their case and spacing, and says when there are none", async () => {
  const deck = await newDeck(PILOT);

  await expect(deck.read({ kind: "search", text: "six  WEEKS" })).resolves.toBe('@s2 @c h1 "Six weeks"');
  await expect(deck.read({ kind: "search", text: "welcome" })).resolves.toBe('@s1 notes "Welcome all."');
  await expect(deck.read({ kind: "search", text: "falcon" })).resolves.toBe('Nothing in the deck says "falcon".');
});

test("[DECK-42] finds words in a drawing, in the alt of a line and over the cells of a table, without what is around them", async () => {
  const deck = await newDeck(`<section id="s1"><svg id="w" width="300" height="100" viewBox="0 0 300 100"><text x="1" y="20">Harbour</text><text x="1" y="60">gate</text></svg><line id="i" from="1,2" to="30,40" alt="Dusk over Delft"><table id="q"><tr><td></td><td>Two <b>ports</b></td></tr><tr><td>One</td><td></td></tr></table></section>`);

  await expect(deck.read({ kind: "search", text: "harbour gate" })).resolves.toBe('@s1 @w drawing "Harbour gate"');
  await expect(deck.read({ kind: "search", text: "dusk" })).resolves.toBe('@s1 @i line "Dusk over Delft"');
  await expect(deck.read({ kind: "search", text: "ports one" })).resolves.toBe('@s1 @q table "Two ports One"');
});

test("[DECK-42] searches decoded words in a drawing, not entity names", async () => {
  const deck = await newDeck(`<section id="s1"><svg id="w" width="300" height="100" viewBox="0 0 300 100"><text x="1" y="20">R&amp;D</text></svg></section>`);

  await expect(deck.read({ kind: "search", text: "R&D" })).resolves.toBe('@s1 @w drawing "R&D"');
  await expect(deck.read({ kind: "search", text: "amp" })).resolves.toBe('Nothing in the deck says "amp".');
});

test("[DECK-42] refuses to show what is not there, and names what is", async () => {
  const { server } = await newDeck(PILOT);
  const missing = await called(server, ["deck_read", { pageId: PAGE, view: { kind: "slide", id: "s9" } }]);

  expect(missing).toMatchObject({ error: "Conflict", code: "target_none" });
  expect(JSON.stringify(missing)).toContain("s1, s2, s3");
});

test("[DECK-40] says what changed after a seq as an edit says it of itself", async () => {
  const deck = await newDeck(PILOT);
  const { seq, text } = await deck.edit({ op: "set", target: { element: "e" }, style: { color: "#ff0000" } });

  await expect(deck.read({ kind: "since", seq: seq - 1 })).resolves.toBe(text);
  await expect(deck.read({ kind: "since", seq })).resolves.toBe(`Nothing changed after ${String(seq)}.`);
});

test("[DECK-40] says in one view what several edits added, moved and took away", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(slides('<section id="n"><p id="x">x</p></section>'), { op: "delete", target: { slide: "s1" }, force: true });
  await deck.edit({ op: "delete", target: { element: "d" }, force: true });
  await deck.edit({ op: "move", target: { slide: "n" }, to: { deck: true }, side: "start" });
  const lines = (await deck.read({ kind: "since", seq: 1 })).split("\n").map((line) => line.replace(/ [0-9a-f]{8} .*/u, ""));

  expect(lines).toStrictEqual(expect.arrayContaining(["@order n s2 s3", "@n", "@s2", "@gone d", "@gone s1"]));
  expect(lines).not.toContain("@s3");
});

test("[DECK-41] asks to read the deck again when the log no longer has all that changed", async () => {
  const deck = await newDeck(PILOT);
  deck.server.clock.time += 2 * WEEK;
  await deck.edit({ op: "set", target: { element: "e" }, style: { color: "#ff0000" } });

  await expect(called(deck.server, ["deck_read", { pageId: PAGE, view: { kind: "since", seq: 0 } }])).resolves.toMatchObject({ error: "ResyncRequired" });
  await expect(called(deck.server, ["deck_read", { pageId: PAGE, view: { kind: "since", seq: 9 } }])).resolves.toMatchObject({ error: "InvalidParams" });
});

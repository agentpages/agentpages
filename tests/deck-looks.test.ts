import { expect, test } from "vitest";
import { saying } from "./support/deck-live.ts";
import { commitIn, doing, opening, sent } from "./support/deck-person.ts";
import { elementOf, newDeck, PILOT, slideOf, slides, themeOf } from "./support/deck-tools.ts";
import { inTurn, uuid } from "./support/store.ts";

test("[DECK-38] moves and resizes an element, and changes nothing else of it", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "set", target: { element: "i" }, style: { position: "absolute", left: "128px", top: "600px", width: "640px" } });
  await deck.edit({ op: "set", target: { element: "i" }, style: { width: null, left: "200px" } });

  await expect(elementOf(deck, "i")).resolves.toBe('<p id="i" style="position:absolute; left:200px; top:600px">Ask Ana</p>');
});

test("[DECK-38] [DECK-43] restyles the deck and one shared look in one op", async () => {
  const deck = await newDeck(PILOT);
  const { text, notices } = await deck.edit({
    op: "set",
    target: { theme: true },
    attrs: {
      colors: { accent: "#1a7fc2", soft: "#556677" },
      fonts: { display: "Georgia, serif" },
      kinds: { p: { "font-size": "30px" } },
      styles: { title: { "font-size": "96px", color: null }, quiet: { color: "var(--soft)" } },
    },
  });
  const theme = await themeOf(deck);

  expect({ text, notices }).toStrictEqual({ text: "@theme changed", notices: ["The theme has a new style, quiet."] });
  expect(theme).toContain("--accent:#1a7fc2");
  expect(theme).toContain("font-size:96px");
  expect(theme).not.toContain("120px");
  expect(theme).toContain(".quiet");
});

test("[DECK-38] takes a colour, the look of a kind and a style out of the theme", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "set", target: { theme: true }, attrs: { colors: { soft: "#556677" }, kinds: { p: { "font-size": "30px" } }, styles: { quiet: { color: "#222222" } } } });
  await deck.edit({ op: "set", target: { theme: true }, attrs: { colors: { soft: null }, kinds: { p: null }, styles: { quiet: null } } });
  const theme = await themeOf(deck);

  expect(["--soft", "30px", ".quiet"].filter((gone) => theme.includes(gone))).toStrictEqual([]);
});

test("[DECK-5] slides that are added leave the looks of the deck as they are", async () => {
  const deck = await newDeck(PILOT);
  const before = await themeOf(deck);
  const { notices } = await deck.edit(slides('<style>.title{font-size:20px}</style><section><h1 class="title">a</h1></section>'));

  expect(notices).toHaveLength(1);
  await expect(themeOf(deck)).resolves.toBe(before);
});

test("[DECK-39] restyles all elements of a kind with a style, and all of one slide", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "set", target: { where: { kind: "text", class: "caption" } }, style: { opacity: "0.5" } });
  await expect(inTurn(["b", "d", "a"], (id) => elementOf(deck, id))).resolves.toStrictEqual([
    '<p id="b" class="caption" style="opacity:0.5">Spring</p>',
    '<p id="d" class="caption" style="opacity:0.5">Two teams</p>',
    '<h1 id="a" class="title">Kestrel pilot</h1>',
  ]);
  const { text } = await deck.edit({ op: "set", target: { where: { slide: "s3" } }, style: { opacity: "0.9" } });
  expect(text.match(/^@(?:h|i) /gmu)).toHaveLength(2);
  expect(text.match(/^@(?:a|c) /gmu)).toBeNull();
});

test("[DECK-39] restyles what is on the slides of one section", async () => {
  const deck = await newDeck(PILOT);
  const person = await opening(deck);
  doing(person, { ops: [
    { op: "insert", root: "outline", things: [{ id: "q1", kind: "section", set: { title: "Start" } }], at: { side: "start" } },
    { op: "move", root: "outline", ids: ["s1", "s2"], at: { side: "end", in: "q1" } },
  ] });
  commitIn(await sent(deck, { copies: [person], opId: uuid(1) }));
  const { text } = await deck.edit({ op: "set", target: { where: { section: "q1", class: "title" } }, style: { opacity: "0.5" } });

  expect([...text.matchAll(/^@([a-i]) /gmu)].map(([, id]) => id)).toStrictEqual(["a", "c"]);
  await expect(elementOf(deck, "h")).resolves.not.toContain("opacity");
  await expect(deck.refused({ op: "set", target: { where: { section: "q2" } }, style: { opacity: "0.5" } })).resolves.toMatchObject({ code: "target_none", message: saying(/There are: q1\./u) });
});

test("[DECK-38] skips a slide, says how the next one comes, and changes the size and the cover of the deck", async () => {
  const deck = await newDeck(PILOT);
  const { text } = await deck.edit(
    { op: "set", target: { slides: ["s2"] }, attrs: { skipped: true, transition: "fade" } },
    { op: "set", target: { deck: true }, attrs: { size: "4:3", title: "Pilot", cover: "s1" } },
  );

  expect(text).toMatch(/^@deck \{.*"cover":"s1".*\}$/mu);
  expect(text).toMatch(/^@s2 [0-9a-f]{8} 5 elements "Six weeks" skipped$/mu);
  await expect(slideOf(deck, "s2")).resolves.toContain('transition="fade"');
  await deck.edit({ op: "set", target: { slide: "s2" }, attrs: { skipped: null } });
  await expect(deck.read({ kind: "outline" })).resolves.not.toContain("skipped");
});

test("[DECK-38] gives an element other styles of the theme, by their names", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "set", target: { element: "i" }, attrs: { class: "title caption" } }, { op: "set", target: { element: "a" }, attrs: { class: null } });

  await expect(elementOf(deck, "i")).resolves.toBe('<p id="i" class="title caption">Ask Ana</p>');
  await expect(elementOf(deck, "a")).resolves.toBe('<h1 id="a">Kestrel pilot</h1>');
});

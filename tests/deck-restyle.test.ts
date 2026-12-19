import { expect, test } from "vitest";
import { called } from "./support/app.ts";
import { saying } from "./support/things-live.ts";
import { personShares } from "./support/deck-person.ts";
import { elementOf, newDeck, PILOT, slides, themeOf } from "./support/deck-tools.ts";
import { op, PAGE } from "./support/store.ts";

const THEME = { theme: true } as const;

test("[DECK-48] restyles every slide in one commit that one restore takes back", async () => {
  const deck = await newDeck(PILOT);
  const before = await themeOf(deck);
  const { seq } = await deck.edit({ op: "set", target: THEME, attrs: { colors: { ink: "#ffffff", accent: "#1a7fc2" }, fonts: { head: "Georgia, serif" }, kinds: { slide: { background: "#102030" } }, styles: { title: { "font-family": "var(--head)" } } } });
  const restored = await called(deck.server, ["state_commit", { pageId: PAGE, scope: "page", opId: op(2), ops: [{ op: "restore", collection: "deck", id: "main", revision: 1, ifRevision: 2 }] }]);

  expect(restored).toMatchObject({ commit: { seq: seq + 1, changes: [{ collection: "deck", id: "main" }] } });
  await expect(themeOf(deck)).resolves.toBe(before);
});

test("[DECK-49] refuses an edit that leaves a name of a colour or a font without one, and says who uses it", async () => {
  const deck = await newDeck(PILOT);

  await expect(deck.refused({ op: "set", target: THEME, attrs: { colors: { accent: null } } })).resolves.toMatchObject({ code: "token_none", message: saying(/--accent .*the style caption\./u) });
  await expect(deck.refused({ op: "set", target: { element: "i" }, style: { color: "var(--acent)" } })).resolves.toMatchObject({ code: "token_none", message: saying(/--acent .*: i\. There are: accent, ink\./u) });
});

test("[DECK-49] takes a new name and what uses it in one edit, in any order", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(
    { op: "set", target: THEME, attrs: { styles: { caption: { color: "var(--brand)" } }, colors: { accent: null } } },
    { op: "set", target: THEME, attrs: { colors: { brand: "#1a7fc2" } } },
  );

  await expect(themeOf(deck)).resolves.toContain("color:var(--brand)");
});

test("[DECK-50] names the elements that keep a look of their own over the new one", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "set", target: { element: "a" }, style: { "font-size": "90px" } }, { op: "set", target: { element: "i" }, style: { color: "#00ff00" } });
  const { notices } = await deck.edit({ op: "set", target: THEME, attrs: { kinds: { p: { color: "#333333" } }, styles: { title: { "font-size": "140px" } } } });

  expect(notices).toStrictEqual(["These keep what they have of their own over the theme: a font-size, i color. Set it to null on them to let the theme through."]);
  await expect(elementOf(deck, "a")).resolves.toContain("font-size:90px");
});

test("[DECK-50] names the elements whose style an edit takes out of the theme", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit(slides('<section id="s4"><p id="z">plain</p></section>'));
  const { notices } = await deck.edit({ op: "set", target: THEME, attrs: { styles: { caption: null } } });

  expect(notices).toStrictEqual(["The style caption is gone, and these had it: b, d."]);
});

test("[DECK-50] names the layouts whose style an edit takes out of the theme", async () => {
  const deck = await newDeck(PILOT);
  const layouts = { end: '<section><p id="by" class="title caption">By</p></section>', start: '<section><p id="name" class="title">Name</p></section>' };
  await deck.edit({ op: "set", target: { theme: true }, attrs: { layouts } });
  const { notices } = await deck.edit({ op: "set", target: { theme: true }, attrs: { styles: { caption: null } } });

  expect(notices).toStrictEqual(["The style caption is gone, and these had it: b, d, the layout end."]);
});

test("[DECK-49] counts the colours of a chart and of words as names, and not what the words say", async () => {
  const deck = await newDeck(PILOT);
  await deck.edit({ op: "insert", at: { slide: "s3" }, side: "end", content: { html: '<pre id="code">var(--none)</pre><p id="w">a <span style="color:var(--ink)">b</span></p><chart id="ch">{"mark":"bar","x":"m","y":["v"],"colors":["var(--accent)"]}\n\nm,v\nJan,1</chart>' } });
  const { message } = await deck.refused({ op: "set", target: THEME, attrs: { colors: { accent: null }, styles: { caption: { color: "#000000" } } } });

  expect(message).toContain("these name it: ch.");
  await expect(deck.refused({ op: "set", target: THEME, attrs: { colors: { ink: null }, styles: { title: { color: "#000000" } } } })).resolves.toMatchObject({ code: "token_none", message: saying(/these name it: w\./u) });
});

test("[DECK-49] lets an edit by when a person took a colour away that something names", async () => {
  const deck = await newDeck(PILOT);
  await personShares(deck, { ops: [{ op: "set", root: "tokens", set: { accent: null } }], opId: op(3) });

  await expect(deck.edit({ op: "set", target: { element: "a" }, style: { opacity: "0.5" } })).resolves.toMatchObject({ notices: [] });
});

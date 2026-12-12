import { mountSlidesView } from "@agentpages/slides";
import { UI_INITIALIZE } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { bench, CAPABILITY, initialized } from "../support/client.ts";
import { slideEdit, wordsOf } from "../support/slides.ts";
import { buttonIn, drawnIn, FOUR, placeIn, press, sectionIn, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const GET = "agentpages/state/get";
const LIST = "agentpages/state/list";

const statusOf = ({ element }: ViewedDeck): string => element.querySelector(".status")?.textContent ?? "none";

const headingOf = (deck: ViewedDeck, box?: string): HTMLElement => {
  const heading = sectionIn(deck, box).querySelector("h1");
  if (heading === null) throw new Error("There is no heading.");
  return heading;
};

const saying = (deck: ViewedDeck, text: string): Parameters<ViewedDeck["commit"]>[0] => wordsOf("s1", { contents: new Map([[headingOf(deck).dataset.element ?? "", { words: [{ text }] }]]) });

test("[DECK-28] a commit over two slides and the theme shows as one change", async () => {
  const deck = await viewDeck({ html: FOUR });
  const sheet = sectionIn(deck).previousElementSibling;
  await deck.commit(saying(deck, "First"), slideEdit("s2", { ops: [{ op: "set", root: "slide", set: { background: "#111111" } }] }));
  await deck.edit({ op: "set", root: "kinds", set: { "h1/color": "#ff0000" } });
  press("ArrowRight");

  expect(headingOf(deck, ".strip").textContent).toBe("First");
  expect(sectionIn(deck).getAttribute("style")).toBe("background: rgb(17, 17, 17);");
  expect(sheet?.textContent).toContain("h1{color:#ff0000}");
});

test("[DECK-28] a slide is not drawn again for a change of another", async () => {
  const deck = await viewDeck({ html: FOUR });
  const [section, text] = [sectionIn(deck), sectionIn(deck).innerHTML];
  await deck.commit(slideEdit("s2", { ops: [{ op: "set", root: "slide", set: { background: "#111111" } }] }));
  await deck.edit({ op: "set", root: "outline", id: "s3", set: { skipped: true } });

  expect(sectionIn(deck)).toBe(section);
  expect(section.innerHTML).toBe(text);
});

test("[DECK-28] the look of the theme is not read again for a change of a slide", async () => {
  const deck = await viewDeck({ html: FOUR });
  const sheet = sectionIn(deck).previousElementSibling?.firstChild;
  await deck.commit(saying(deck, "First"));
  await deck.pass();

  expect(headingOf(deck).textContent).toBe("First");
  expect(sectionIn(deck).previousElementSibling?.firstChild).toBe(sheet);
});

test("[DECK-28] a slide that nobody wrote yet is blank, and shows once it is written", async () => {
  const deck = await viewDeck({ html: "<section><h1>One</h1></section>", outline: [{ id: "new", kind: "slide" }] });
  const before = [drawnIn(deck), placeIn(deck)];
  await deck.commit(slideEdit("new", { ops: [{ op: "insert", root: "elements", things: [{ id: "a", kind: "group" }], at: { side: "end" } }] }));
  await deck.pass();

  expect(before).toStrictEqual(["", "1 / 1 browse"]);
  expect(sectionIn(deck).hasAttribute("class")).toBe(false);
  expect(drawnIn(deck)).toBe("<div></div>");
});

test("[DECK-28] a deck that nobody wrote yet says what to do, and has no show", async () => {
  const deck = await viewDeck();
  const note = deck.element.querySelector<HTMLElement>(".note");
  press("f");
  press("ArrowRight");

  expect([note?.textContent, note?.hidden, placeIn(deck), buttonIn(deck, "Present").disabled]).toStrictEqual(["No slides yet. Ask your agent to write some.", false, "0 / 0 browse", true]);
  await deck.edit({ op: "insert", root: "outline", things: [{ id: "a", kind: "slide" }], at: { side: "end" } });
  expect([note?.hidden, placeIn(deck)]).toStrictEqual([true, "1 / 1 browse"]);
});

test("[DECK-29] a deck that cannot be read is read anew after a while", async () => {
  const deck = await viewDeck({ html: FOUR, refuses: [GET] });
  const before = [statusOf(deck), placeIn(deck)];
  deck.refused.clear();
  await deck.pass(4999);
  const early = placeIn(deck);
  await deck.pass(1);

  expect([before, early]).toStrictEqual([["Offline", " browse"], " browse"]);
  expect([statusOf(deck), placeIn(deck)]).toStrictEqual(["", "1 / 4 browse"]);
});

test("[DECK-29] keys before the deck is there do nothing", async () => {
  const deck = await viewDeck({ html: FOUR, refuses: [GET] });

  expect([press("ArrowRight"), press("f"), placeIn(deck)]).toStrictEqual([true, true, " browse"]);
});

test.each([LIST, GET])("[DECK-29] a person who waits for the answers to %s is told so, until the deck is there", async (method) => {
  const deck = await viewDeck({ html: FOUR, leaves: [method] });
  deck.timers.advance(1999);
  const early = statusOf(deck);
  deck.timers.advance(1);
  const late = statusOf(deck);
  deck.answer();
  await deck.pass();

  expect([early, late, statusOf(deck), placeIn(deck)]).toStrictEqual(["", "Loading…", "", "1 / 4 browse"]);
});

/** An op that writes a slide anew. */
const group = (id: string): Parameters<ViewedDeck["commit"]>[0] => slideEdit(id, { ops: [{ op: "insert", root: "elements", things: [{ id: "a", kind: "group" }], at: { side: "end" } }] });

test("[DECK-29] two changes that cannot be read make the view read the deck anew once, and nothing meanwhile", async () => {
  const deck = await viewDeck({ html: FOUR });
  deck.refused.add(GET);
  await deck.commit(group("x"));
  await deck.commit(group("y"));
  await deck.pass();
  deck.refused.clear();
  const before = deck.asked.length;
  await deck.pass(4999);
  const meanwhile = deck.asked.length;
  await deck.pass(1);
  const again = deck.asked.slice(meanwhile).filter((method) => method === LIST);

  expect([meanwhile - before, again, statusOf(deck)]).toStrictEqual([0, [LIST, LIST, LIST], ""]);
});

test("[DECK-28] a change of what the view has is merged, and no document is read for it", async () => {
  const deck = await viewDeck({ html: FOUR });
  const reads = (): number => deck.asked.filter((method) => method === GET).length;
  const before = reads();
  await deck.edit({ op: "set", root: "kinds", set: { "h1/color": "#ff0000" } });
  await deck.commit(slideEdit("s1", { ops: [{ op: "set", root: "slide", set: { background: "#111111" } }] }));
  await deck.pass();

  expect(sectionIn(deck).getAttribute("style")).toBe("background: rgb(17, 17, 17);");
  expect(reads()).toBe(before);
});

test("[DECK-28] a slide whose words are deleted holds none", async () => {
  const deck = await viewDeck({ html: FOUR });
  await deck.commit({ op: "delete", collection: "words", id: "s1" });
  await deck.pass();

  expect(drawnIn(deck)).toBe("<h1></h1>");
});

test("[DECK-29] a deck that is there stays while the Store does not answer, and says that it may be old", async () => {
  const deck = await viewDeck({ html: FOUR });
  await deck.pass(2000);
  const loaded = statusOf(deck);
  deck.refused.add("agentpages/state/commits");
  await deck.commit(saying(deck, "First"));
  await deck.pass(5000);
  const before = [statusOf(deck), headingOf(deck).textContent];
  deck.refused.clear();
  await deck.pass(5000);
  await deck.pass(5000);

  expect([loaded, before]).toStrictEqual(["", ["Offline", "One"]]);
  expect([statusOf(deck), headingOf(deck).textContent]).toStrictEqual(["", "First"]);
});

const { state: _state, ...STATELESS } = CAPABILITY;

test.each([initialized(STATELESS), {}])("[DECK-29] a view of a host without state says that it cannot open the deck", async (answer) => {
  const { host, ports } = bench();
  const element = document.createElement("div");
  const mounting = mountSlidesView(element, ports);
  await host.answer(UI_INITIALIZE, answer);
  await mounting;

  expect(element.innerHTML).toBe('<p role="alert">This deck could not be opened. Reload the page to try again.</p>');
});

/** The slide of a heading whose words someone wrote as they liked. */
const holding = async (content: object): Promise<string> => {
  const deck = await viewDeck({ html: "<section><h1>One</h1></section>" });
  await deck.commit({ op: "put", collection: "words", id: "s1", data: { contents: { [headingOf(deck).dataset.element ?? ""]: content }, notes: [] } });
  await deck.pass();
  return drawnIn(deck);
};

const HARMLESS: Record<string, [content: object, drawn: string]> = {
  "a link that runs": [{ words: [{ text: "x", href: "javascript:alert(1)" }] }, "<h1></h1>"],
  "a look that no element may have": [{ words: [{ text: "x", look: { position: "fixed", color: "#ff0000", background: "url(https://a.test/)" } }] }, '<h1><span style="color: rgb(255, 0, 0);">x</span></h1>'],
  "what only a chart may hold": [{ csv: "a,b" }, "<h1></h1>"],
  "HTML in words": [{ words: [{ text: "<img src=x>" }] }, "<h1>&lt;img src=x&gt;</h1>"],
};

test.each(Object.entries(HARMLESS))("[DECK-26] %s has no effect", async (_title, [content, drawn]) => {
  expect(await holding(content)).toBe(drawn);
});

const drawing = async (svg: string): Promise<string> => {
  const deck = await viewDeck({ html: '<section><svg viewBox="0 0 1 1"><path d="M0 0"></path></svg></section>' });
  const id = sectionIn(deck).querySelector("svg")?.dataset.element ?? "";
  await deck.commit(wordsOf("s1", { contents: new Map([[id, { svg }]]) }));
  await deck.pass();
  return drawnIn(deck);
};

test.each([
  ['<svg onload="alert(1)"><script>alert(1)</script><foreignObject><p>x</p></foreignObject><path d="M0 0" onclick="alert(1)" fill="#ff0000"/></svg>', '<svg><path d="M0 0" fill="#ff0000"></path></svg>'],
  ['<svg><!-- a --><image href="https://a.test/a.png"/><use xlink:href="#a"/><use href="https://a.test/#a"/></svg>', '<svg><use href="#a"></use><use></use></svg>'],
  ["no drawing", "<svg></svg>"],
])("[DECK-26] the drawing %s keeps only what a drawing may have", async (svg, drawn) => {
  expect(await drawing(svg)).toBe(drawn);
});

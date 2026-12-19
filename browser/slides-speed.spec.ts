import { expect, type Page } from "@playwright/test";
import { deckOps } from "../tests/support/slides.ts";
import { inTurn } from "../tests/support/store.ts";
import { expectWithin } from "./support/speed.ts";
import { test } from "./support/test.ts";
import { publishTyped, type TypedPage } from "./support/typed-page.ts";
import type { Deployment } from "../tests/support/agent.ts";

test.describe.configure({ mode: "serial" });

const TEXTS = Array.from({ length: 9 }, (_, at) => `<li>What the slide says in its line ${String(at)}, with <b>some words</b> in bold</li>`);

/** A slide of ten elements with words each. */
const slideOf = (at: number): string =>
  `<section><h1>Slide ${String(at)}</h1>${TEXTS.map((text) => text.replaceAll("li>", "p>")).join("")}</section>`;

/** The most ops that go in one commit. */
const MOST = 1000;

const publishLong = async (command: Deployment, slides: number): Promise<TypedPage> => {
  const deck = await publishTyped(command, { typeId: "slides", title: "Long deck" });
  const ops = deckOps(Array.from({ length: slides }, (_, at) => slideOf(at + 1)));
  await inTurn(Array.from({ length: Math.ceil(ops.length / MOST) }, (_, at) => ops.slice(at * MOST, (at + 1) * MOST)), deck.commit);
  return deck;
};

/** What a page asks for from now on. */
const asksOf = (page: Page): { requests: number; bytes: number } => {
  const asked = { requests: 0, bytes: 0 };
  page.on("response", (response) => {
    if (response.request().method() !== "POST") return;
    asked.requests += 1;
    void response.body().then((body) => Object.assign(asked, { bytes: asked.bytes + body.length }), () => asked);
  });
  return asked;
};

/** How many slides a deck has, and the most requests that it may take to open: one for each hundred documents, for each text of the first slide, and a few for what is around the deck. */
const DECKS = [[60, 35], [200, 50]] as const;

for (const [slides, most] of DECKS) {
  test(`[DECK-106] [LIVE-14] a deck of ${String(slides)} slides shows its first one soon, and does not ask for each element`, async ({ page, command }, info) => {
    const { url } = await publishLong(command, slides);
    const view = page.frameLocator("iframe");
    const asked = asksOf(page);
    const open = async (): Promise<number> => {
      const began = performance.now();
      await page.goto(url);
      await view.locator(".box h1", { hasText: "Slide 1" }).waitFor();
      return performance.now() - began;
    };
    await open();
    await view.locator(".strip li:last-child h1", { hasText: `Slide ${String(slides)}` }).waitFor({ state: "attached" });
    info.annotations.push({ type: "speed", description: `${String(asked.requests)} requests, ${String(asked.bytes)} bytes` });

    expect(asked.requests).toBeLessThanOrEqual(most);
    await expectWithin(info, { name: "Open to first slide", ms: 1000, measure: open });
  });
}

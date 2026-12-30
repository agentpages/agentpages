import { expect, test } from "vitest";
import type { Theme } from "@agentpages/deck";
import { accepted, counter, NO_THEME } from "./support/deck-html.js";

const RED = { color: "#ff0000" };

const twoOf = (name: string): string => `<style>.${name}{color:green}</style><section><div class="${name}">a</div><div class="${name}">b</div></section>`;

const sharedIn = (html: string, styles: Theme["styles"]): { names: string[]; notices: string[] } => {
  const { added, notices } = accepted(html, { theme: { ...NO_THEME, styles }, hasSlides: true, newId: counter() });
  return { names: added.styles.map(({ name }) => name), notices };
};

test("[DECK-5] a free name counts up from 2 past those the deck has", () => {
  const styles = ["card", "card-2"].map((name) => ({ id: name, name, style: RED }));

  expect(sharedIn(twoOf("card"), styles).names).toStrictEqual(["card-3"]);
});

test("[DECK-5] a free name is no longer than a name may be", () => {
  const name = "c".repeat(64);

  expect(sharedIn(twoOf(name), [{ id: "s1", name, style: RED }]).names).toStrictEqual([`${"c".repeat(62)}-2`]);
});

test("[DECK-5] a style of the same look is the one the deck has only when its name is the name or that with a number", () => {
  const green = { color: "#008000" };
  const namesBeside = (name: string): string[] => sharedIn(twoOf("card"), [{ id: "s1", name, style: green }]).names;

  expect([namesBeside("card-2"), namesBeside("card-x"), namesBeside("cardx2")]).toStrictEqual([[], ["card"], ["card"]]);
});

test("[DECK-4] a rule of the page for a class or a tag of the theme stands in place of what the theme says of it", () => {
  const styleOf = (html: string, theme: Theme): unknown => accepted(html, { theme, hasSlides: true, newId: counter() }).slides[0]?.slide.elements[0]?.style;
  const styles = [{ id: "s1", name: "card", style: { width: "480px" } }];

  expect(styleOf('<style>section > div{font-style:italic}.card{color:green}</style><section><div class="card">a</div></section>', { ...NO_THEME, styles })).toStrictEqual({ color: "#008000", "font-style": "italic" });
  expect(styleOf("<style>h1{font-style:italic}</style><section><h1>a</h1></section>", { ...NO_THEME, kinds: { h1: RED } })).toStrictEqual({ color: "#000000", "font-style": "italic" });
});

test("[DECK-4] a rule of the page for a class keeps what the theme says of the tag of that name", () => {
  const theme = { ...NO_THEME, kinds: { h1: RED } };

  expect(accepted('<style>.h1{font-style:italic}</style><section><h1 class="h1">a</h1></section>', { theme }).slides[0]?.slide.elements[0]?.style).toStrictEqual({ "font-style": "italic" });
});

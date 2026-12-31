import JSZip from "jszip";
import { beforeEach, expect, test } from "vitest";
import { fromBase64, type ViewExportParams, type ViewExportResult } from "@agentpages/protocol";
import { setup } from "../support/pptx-layout.ts";
import { browserWith } from "../support/pptx-pictures.ts";
import { all, xml } from "../support/pptx-xml.ts";
import { askWithoutDeck, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const exportOf = async (deck: ViewedDeck, asked: ViewExportParams): Promise<ViewExportResult> => {
  const made = await deck.export(asked);
  if (made === undefined) throw new Error("No export.");
  return made;
};

beforeEach(() => {
  setup();
  browserWith();
});

const DUSK = { id: "dusk", mimeType: "image/png", text: "a dusk" };

const LOSSES = [
  "filter:blur(2px)",
  "box-shadow:0px 1px 2px #000000",
  "text-shadow:0px 1px 2px #000000",
  "mix-blend-mode:multiply",
  "border-top-left-radius:10px",
  "opacity:0.5",
  "font-variant-numeric:tabular-nums",
  "writing-mode:vertical-rl",
  "font-size:1px",
  "letter-spacing:6000px",
  "line-height:3000px",
  ...["100", "200", "300", "500", "600", "800", "900"].map((weight) => `font-weight:${weight}`),
];

const slideWithLosses = (count: number): string => {
  const weights = LOSSES.slice(11).map((style) => `<p style="${style}">w</p>`).join("");
  const slideStyle = "border-left:1px solid #006655;transform:rotate(1deg)";
  const body = `<p style="${LOSSES.slice(0, 11).join(";")}">a</p>${weights}`;
  if (count === 20) return `<section style="${slideStyle}">${body}</section>`;
  if (count === 21) return `<section style="${slideStyle}">${body}<aside><p><b>n</b></p></aside></section>`;
  return `<section style="${slideStyle}" transition="move">${body}<aside><p><b>n</b></p></aside></section>`;
};

test("[VIEW-6] [DECK-108] exporting a deck returns a PowerPoint ZIP with media and grouped losses, and reports missing files", async () => {
  const html = `<section style="border-left:1px solid #006655"><p style="opacity:0.5">One</p><img src="file:dusk" alt=""></section><section><p style="opacity:0.5">Two</p></section>`;
  const withFile = await viewDeck({ html, files: [DUSK] });
  const exported = await exportOf(withFile, { format: "pptx" });
  const zip = await JSZip.loadAsync(fromBase64(exported.blob));
  const texts = await Promise.all([1, 2].map(async (n) => all(await xml(zip, `ppt/slides/slide${String(n)}.xml`), "t").map((node) => node.textContent)));
  const withoutFile = await viewDeck({ html, lacks: "files" });
  const bare = await exportOf(withoutFile, { format: "pptx" });
  const bareZip = await JSZip.loadAsync(fromBase64(bare.blob));

  expect(texts).toStrictEqual([["One"], ["Two"]]);
  expect(zip.file(/^ppt\/media\//u)).toHaveLength(1);
  expect(exported.losses).toStrictEqual(["Element opacity: slides 1 (s1), 2 (s2).", "Slide border: slide 1 (s1)."]);
  expect(bareZip.file(/^ppt\/media\//u)).toHaveLength(0);
  expect(bare.losses).toContain("Could not export picture: slide 1 (s1).");
});

test("[VIEW-6] [DECK-108] exporting a single part makes a one-slide PowerPoint file", async () => {
  const deck = await viewDeck({ html: `<section><p>One</p></section><section><p>Two</p></section>` });
  const exported = await exportOf(deck, { format: "pptx", part: "s2" });
  const zip = await JSZip.loadAsync(fromBase64(exported.blob));
  const texts = all(await xml(zip, "ppt/slides/slide1.xml"), "t").map((node) => node.textContent);

  expect([zip.file(/^ppt\/slides\/slide\d+\.xml$/u).length, texts, exported.losses]).toStrictEqual([1, ["Two"], []]);
});

test("[VIEW-6] the exporter rejects unsupported formats, missing slides and empty decks", async () => {
  const deck = await viewDeck({ html: `<section><p>One</p></section>` });
  const empty = await viewDeck({ html: `<section><p>One</p></section>`, outline: [] });

  await expect(deck.export({ format: "pdf" })).rejects.toThrow("A deck is not made into pdf.");
  await expect(deck.export({ format: "pptx", part: "s9" })).rejects.toThrow("The deck has no slide s9.");
  await expect(empty.export({ format: "pptx" })).rejects.toThrow("The deck has no slide undefined.");
});

test.each([
  { count: 20, more: false, tail: "Slide border: slide 1 (s1)." },
  { count: 21, more: true, tail: "And 2 other kinds of loss." },
  { count: 22, more: true, tail: "And 3 other kinds of loss." },
])("[VIEW-6] [DECK-108] $count distinct loss kinds are capped at twenty lines", async ({ count, more, tail }) => {
  const deck = await viewDeck({ html: slideWithLosses(count) });
  const { losses } = await exportOf(deck, { format: "pptx" });

  expect([losses.length, losses.some((line) => line.includes("other kinds of loss")), losses.at(-1)]).toStrictEqual([20, more, tail]);
});

test("[VIEW-5] a view that cannot show a deck refuses to export it", async () => {
  const { error } = await askWithoutDeck("agentpages/view/export", { format: "pptx" });

  expect(error).toMatchObject({ message: "Error: There is no deck to make a file of." });
});

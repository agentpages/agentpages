import { expect, test } from "vitest";
import { addressed, cuts, showPictures } from "../support/pictures.ts";
import { sectionIn, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const DUSK = { id: "dusk", mimeType: "image/png", text: "a dusk" };

const FILES = [
  DUSK,
  { id: "arches", mimeType: "video/mp4", text: "a clip" },
];

const GET = "agentpages/files/get";

const one = (deck: ViewedDeck, selector: string): HTMLElement => {
  const found = sectionIn(deck).querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`There is no ${selector}.`);
  return found;
};

const srcOf = (element: Element | null | undefined): string => element?.getAttribute("src") ?? "none";

const saidOf = (element: Element): string[] => [...element.attributes].map(({ name, value }) => `${name}=${value}`).toSorted();

const repaint = (deck: ViewedDeck, size: string): Promise<void> => deck.edit({ op: "set", root: "kinds", set: { "h1/font-size": size } });

test("[DECK-25] a picture shows its file, which is read once for the stage and the strip", async () => {
  showPictures();
  const deck = await viewDeck({ files: FILES, html: '<section><img src="file:dusk" alt="Dusk" style="width:100px"></section><section><img src="file:dusk" alt=""></section>' });
  const [stage, strip] = [one(deck, "img"), sectionIn(deck, ".strip").querySelector("img")];
  const blob = addressed.get(srcOf(stage));

  expect([await blob?.text(), blob?.type]).toStrictEqual(["a dusk", "image/png"]);
  expect([stage.getAttribute("alt"), strip?.alt]).toStrictEqual(["Dusk", "Dusk"]);
  expect(srcOf(strip)).toBe(srcOf(stage));
  expect(deck.asked.filter((method) => method === GET)).toHaveLength(1);
  expect(stage.hasAttribute("role")).toBe(false);
});

test("[DECK-25] a picture stays the same one while the slide around it changes", async () => {
  showPictures();
  const deck = await viewDeck({ files: FILES, html: '<section><img src="file:dusk" alt="Dusk" style="width:100px"><video src="file:arches" poster="file:dusk"></video></section>' });
  const [picture, video] = [one(deck, "img"), one(deck, "video")];
  const before = saidOf(picture);
  await repaint(deck, "50px");

  expect(one(deck, "img")).toBe(picture);
  expect(one(deck, "video")).toBe(video);
  expect(saidOf(picture)).toStrictEqual(before);
  expect([srcOf(video), video.getAttribute("poster")]).toStrictEqual([expect.stringMatching(/^blob:/u), srcOf(picture)]);
});

test("[DECK-25] a picture that is not there yet has no address, and is asked for again", async () => {
  showPictures();
  const deck = await viewDeck({ html: '<section><img src="file:dusk" alt="Dusk"></section>' });
  const before = srcOf(one(deck, "img"));
  await deck.putFile(DUSK);
  await repaint(deck, "50px");

  expect(before).toBe("none");
  expect(srcOf(one(deck, "img"))).toBe("blob:1");
});

test("[DECK-25] a cropped picture is what its crop leaves, cut once", async () => {
  showPictures();
  const deck = await viewDeck({ files: FILES, html: '<section><img src="file:dusk" alt="" crop-left="25%" crop-top="10%" crop-right="5%" crop-bottom="20%"><img src="file:dusk" alt="" crop-left="50%"><img src="file:dusk" alt=""></section>' });
  const pictures = [...sectionIn(deck).querySelectorAll("img")].map((picture) => srcOf(picture));

  expect(cuts).toStrictEqual([
    [100, 20, 280, 140, 0, 0, 280, 140, 2],
    [200, 0, 200, 200, 0, 0, 200, 200, 2],
  ]);
  expect(pictures).toStrictEqual(["data:cut 1", "data:cut 2", "blob:1"]);
});

test("[DECK-25] a crop of a picture that is not there has no address", async () => {
  showPictures();
  const deck = await viewDeck({ html: '<section><img src="file:dusk" alt="" crop-left="25%"></section>' });

  expect(srcOf(one(deck, "img"))).toBe("none");
  expect(cuts).toStrictEqual([]);
});

const propertiesOf = (video: Element | null | undefined): unknown => video instanceof HTMLVideoElement && [video.muted, video.loop, video.autoplay, video.controls, video.preload, video.getAttribute("aria-label")];

test.each([
  ['<video src="file:arches"></video>', [true, false, false, true, "metadata", null]],
  ['<video src="file:arches" sound alt="A walk"></video>', [false, false, false, true, "metadata", "A walk"]],
  ['<video src="file:arches" loop start="auto"></video>', [true, true, true, false, "metadata", null]],
  ['<video src="file:arches" start="click"></video>', [true, false, false, true, "metadata", null]],
])("[DECK-25] the video %s plays on the stage as it says, and not in the strip", async (html, properties) => {
  showPictures();
  const deck = await viewDeck({ files: FILES, html: `<section>${html}</section>` });
  const [, isLoop, , , preload, name] = properties;

  expect(propertiesOf(one(deck, "video"))).toStrictEqual(properties);
  expect(propertiesOf(sectionIn(deck, ".strip").querySelector("video"))).toStrictEqual([true, isLoop, false, false, preload, name]);
});

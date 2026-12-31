import { expect, test } from "vitest";
import { addressed, cuts, showPictures } from "../support/pictures.ts";
import { onSlideIn, sectionIn, viewDeck, type ViewedDeck } from "../support/slides-view.ts";
import { viewThings } from "../support/slides-things.ts";

const DUSK = { id: "dusk", mimeType: "image/png", text: "a dusk" };

const FILES = [
  DUSK,
  { id: "arches", mimeType: "video/mp4", text: "a clip" },
];

const GET = "agentpages/files/get";

const srcOf = (element: Element | null | undefined): string => element?.getAttribute("src") ?? "none";

const saidOf = (element: Element): string[] => [...element.attributes].map(({ name, value }) => `${name}=${value}`).toSorted();

const repaint = (deck: ViewedDeck, size: string): Promise<void> => deck.edit({ op: "set", root: "kinds", set: { "h1/font-size": size } });

test("[DECK-25] a picture shows its file, which is read once for the stage and the strip", async () => {
  showPictures();
  const deck = await viewDeck({ files: FILES, html: '<section><img src="file:dusk" alt="Dusk" style="width:100px"></section><section><img src="file:dusk" alt=""></section>' });
  const [stage, strip] = [onSlideIn(deck, "img"), sectionIn(deck, ".strip").querySelector("img")];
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
  const [picture, video] = [onSlideIn(deck, "img"), onSlideIn(deck, "video")];
  const [before, changed] = [saidOf(picture), new Array<string | null>()];
  const watch = new MutationObserver((records) => { changed.push(...records.map(({ attributeName }) => attributeName)); });
  watch.observe(picture, { attributes: true, attributeFilter: ["src"] });
  watch.observe(video, { attributes: true, attributeFilter: ["src", "poster"] });
  await repaint(deck, "50px");

  expect(onSlideIn(deck, "img")).toBe(picture);
  expect(onSlideIn(deck, "video")).toBe(video);
  expect(saidOf(picture)).toStrictEqual(before);
  expect(changed).toStrictEqual([]);
  expect([srcOf(video), video.getAttribute("poster")]).toStrictEqual([expect.stringMatching(/^blob:/u), srcOf(picture)]);
});

const PICTURE = { id: "p", kind: "picture", set: { file: "dusk", alt: "Dusk", width: "100px" } };

test("[DECK-25] a picture that changes says no more than what it is now", async () => {
  showPictures();
  const { deck, change } = await viewThings([PICTURE], { files: FILES });
  const before = saidOf(onSlideIn(deck, "img"));
  await change({ op: "set", root: "elements", id: "p", set: { alt: null, width: null } });
  const plain = saidOf(onSlideIn(deck, "img"));
  await change({ op: "set", root: "elements", id: "p", set: { file: "gone" } });
  const gone = saidOf(onSlideIn(deck, "img"));
  const asked = deck.asked.filter((method) => method === GET).length;
  await change({ op: "set", root: "elements", id: "p", set: { file: null } });

  expect(before).toStrictEqual(["alt=Dusk", "data-element=p", "data-picture=late", "src=blob:1", "style=width: 100px;"]);
  expect(plain).toStrictEqual(["alt=", "data-element=p", "data-picture=late", "src=blob:1"]);
  expect([gone, saidOf(onSlideIn(deck, "img"))]).toStrictEqual([["alt=", "data-element=p", "data-picture=lost"], ["alt=", "data-element=p", "data-picture=lost"]]);
  expect(deck.asked.filter((method) => method === GET)).toHaveLength(asked);
});

test("[DECK-25] a picture leaves its place empty until it is there, and shows its words only when it cannot be had", async () => {
  showPictures();
  const { deck, change } = await viewThings([PICTURE, { id: "q", kind: "picture", set: { file: "none", alt: "Dawn" } }], { files: FILES });
  const [there, missing] = [onSlideIn(deck, '[data-element="p"]'), onSlideIn(deck, '[data-element="q"]')];
  const seen = [there.dataset.picture, missing.dataset.picture];
  there.dispatchEvent(new Event("load"));
  await change({ op: "set", root: "elements", id: "p", set: { width: "200px" } });
  seen.push(there.dataset.picture);
  there.dispatchEvent(new Event("error"));

  expect([...seen, there.dataset.picture]).toStrictEqual(["late", "lost", "shown", "lost"]);
  expect(onSlideIn(deck, '[data-element="p"]')).toBe(there);
});

test("[DECK-25] a video without a file or a poster asks for none", async () => {
  const { deck } = await viewThings([{ id: "v", kind: "video" }], { files: FILES });

  expect(saidOf(onSlideIn(deck, "video")).filter((said) => /^(?:src|poster)=/u.test(said))).toStrictEqual([]);
  expect(deck.asked).not.toContain(GET);
});

test("[DECK-25] a host that has no files shows the words of a picture", async () => {
  const deck = await viewDeck({ html: '<section><img src="file:dusk" alt="Dusk"></section>', lacks: "files" });

  expect(saidOf(onSlideIn(deck, "img"))).toContain("alt=Dusk");
  expect([srcOf(onSlideIn(deck, "img")), deck.asked.includes(GET)]).toStrictEqual(["none", false]);
});

test("[DECK-25] a picture that is not there yet has no address, and is asked for again", async () => {
  showPictures();
  const deck = await viewDeck({ html: '<section><img src="file:dusk" alt="Dusk"></section>' });
  const before = srcOf(onSlideIn(deck, "img"));
  await deck.putFile(DUSK);
  await repaint(deck, "50px");

  expect(before).toBe("none");
  expect(srcOf(onSlideIn(deck, "img"))).toBe("blob:1");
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

  expect(srcOf(onSlideIn(deck, "img"))).toBe("none");
  expect(cuts).toStrictEqual([]);
});

const propertiesOf = (video: Element | null | undefined): unknown => video instanceof HTMLVideoElement && [video.muted, video.loop, video.autoplay, video.controls, video.preload, video.getAttribute("aria-label"), video.playsInline, video.getAttribute("role")];

test.each([
  ['<video src="file:arches"></video>', [true, false, false, true, "metadata", null]],
  ['<video src="file:arches" sound alt="A walk"></video>', [false, false, false, true, "metadata", "A walk"]],
  ['<video src="file:arches" loop start="auto"></video>', [true, true, true, false, "metadata", null]],
  ['<video src="file:arches" start="click"></video>', [true, false, false, true, "metadata", null]],
])("[DECK-25] the video %s plays on the stage as it says, and not in the strip", async (html, properties) => {
  showPictures();
  const deck = await viewDeck({ files: FILES, html: `<section>${html}</section>` });
  const [, isLoop, , , preload, name] = properties;

  expect(propertiesOf(onSlideIn(deck, "video"))).toStrictEqual([...properties, true, null]);
  expect(propertiesOf(sectionIn(deck, ".strip").querySelector("video"))).toStrictEqual([true, isLoop, false, false, preload, name, true, null]);
});

test("[DECK-25] a picture that the browser has no room to cut is empty", async () => {
  showPictures({ canDraw: false });
  const deck = await viewDeck({ files: FILES, html: '<section><img src="file:dusk" alt="" crop-left="25%"></section>' });

  expect([srcOf(onSlideIn(deck, "img")), cuts]).toStrictEqual(["data:cut 0", []]);
});

import { beforeEach, expect, test, vi } from "vitest";
import { all, attr, one } from "../support/pptx-xml.ts";
import { exportOf, setup, slide, style } from "../support/pptx-layout.ts";
import { browserWith, DRAWN, exported, still } from "../support/pptx-pictures.ts";

beforeEach(setup);

test.each([
  ["image/png", "png"],
  ["image/jpeg", "jpeg"],
  ["image/gif", "gif"],
])("[SLIDE-44] a picture of type %s keeps its own bytes, and its crop can be changed in PowerPoint", async (type, ending) => {
  const { calls, held } = browserWith();
  const { page, media, losses } = await exported(still("picture", { file: type, "crop-left": "12.5%", "crop-top": "25%" }));

  expect([media, losses, calls.length, held.size]).toStrictEqual([[[ending, type]], [], 1, 0]);
  expect(["l", "t", "r", "b"].map((side) => attr(one(page, "srcRect"), side))).toStrictEqual(["12500", "25000", "0", "0"]);
});

test("[SLIDE-44] a picture that is not cropped says nothing of a crop", async () => {
  browserWith();
  const { page } = await exported(still("picture", { file: "image/png" }));

  expect(one(page, "srcRect").attributes).toHaveLength(0);
});

test("[SLIDE-44] a picture of a type that PowerPoint lacks is drawn again in the size of its box", async () => {
  const { calls, held } = browserWith();
  const webp = { ...still("picture", { file: "image/webp" }), style: { ...style, width: "240.4px", height: "59.6px" } };
  const { page, media, losses } = await exported(webp);

  expect([media, losses, held.size]).toStrictEqual([[["png", DRAWN]], [], 0]);
  expect(calls).toStrictEqual([["drawImage", "blob:image/webp-1", 0, 0, 240, 60]]);
  expect(all(page, "pic")).toHaveLength(1);
});

test("[SLIDE-44] a video is shown by its poster, and one without a poster is reported", async () => {
  browserWith();
  const shown = await exported(still("video", { file: "video/mp4", poster: "image/jpeg" }));
  const none = await exported(still("video", { file: "image/png" }));

  expect([shown.media, shown.losses]).toStrictEqual([[["jpeg", "image/jpeg"]], ["Picture fit contain", "video exported as a static picture"]]);
  expect([none.media, none.losses]).toStrictEqual([[], ["Could not export video"]]);
});

test("[SLIDE-44] a poster of a type that PowerPoint lacks is drawn again", async () => {
  const { calls } = browserWith();
  const { media } = await exported(still("video", { file: "video/mp4", poster: "image/webp" }));

  expect([media, calls]).toStrictEqual([[["png", DRAWN]], [["drawImage", "blob:image/webp-2", 0, 0, 240, 60]]]);
});

test("[SLIDE-44] a drawing is drawn at the size of its box, in the colour and the font around it", async () => {
  const { calls } = browserWith();
  vi.spyOn(SVGSVGElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(150, 270, 240, 60));
  const { media, losses } = await exported(still("drawing"), '<svg viewBox="0 0 4 2"><path d="M0 0L4 2"/></svg>');
  const [[call, address, ...box] = []] = calls;
  const svg = new DOMParser().parseFromString(decodeURIComponent(String(address).replace("data:image/svg+xml;charset=utf-8,", "")), "image/svg+xml").documentElement;

  expect([media, losses, calls.length, call, box]).toStrictEqual([[["png", DRAWN]], ["drawing exported as a static picture"], 1, "drawImage", [0, 0, 240, 60]]);
  expect([svg.namespaceURI, attr(svg, "viewBox"), attr(one(svg, "path"), "d")]).toStrictEqual(["http://www.w3.org/2000/svg", "0 0 4 2", "M0 0L4 2"]);
  expect(attr(svg, "style")).toMatch(/^width:240px;height:60px;color:rgb\(0, 102, 85\);font:.*Georgia/u);
});

test("[SLIDE-44] a page in a page is its name in the middle of its box, and says so", async () => {
  const { calls } = browserWith();
  const frame = { ...still("frame", { alt: "Budget" }), style: { ...style, background: "#fedcba" } };
  const { page, media, losses } = await exported(frame);
  const look = { font: "20px / 32px Georgia", textAlign: "center", textBaseline: "middle", canvas: [240, 60] };

  expect([media, losses, attr(one(one(page, "pic"), "cNvPr"), "descr")]).toStrictEqual([[["png", DRAWN]], ["Frame shows only its label", "frame exported as a static picture"], "Budget"]);
  expect(calls).toMatchObject([
    ["fillRect", 0, 0, 240, 60, { ...look, fillStyle: "rgb(254, 220, 186)" }],
    ["fillText", "Budget", 120, 30, 240, { ...look, fillStyle: "rgb(0, 102, 85)" }],
  ]);
});

const BROKEN = new DOMException("Broken.", "EncodingError");

test.each([
  { why: "cannot be decoded", faults: { broken: { address: "image/png", error: BROKEN } }, attributes: { file: "image/png" } },
  { why: "cannot be cut", faults: { broken: { address: "image/png", error: BROKEN } }, attributes: { file: "image/png", "crop-top": "10%" } },
  { why: "finds no canvas", faults: { canPaint: false }, attributes: { file: "image/webp" } },
  { why: "is of no size", faults: { canSave: false }, attributes: { file: "image/webp" } },
])("[SLIDE-44] a picture that $why is left out and reported", async ({ faults, attributes }) => {
  const { held } = browserWith(faults);
  const { page, media, losses } = await exported(still("picture", attributes));

  expect([media, losses, all(page, "pic").length, held.size]).toStrictEqual([[], ["Could not export picture"], 0, 0]);
});

test("[SLIDE-44] a video whose poster cannot be decoded is left out and reported", async () => {
  const { held } = browserWith({ broken: { address: "image/jpeg", error: BROKEN } });
  const { page, media, losses } = await exported(still("video", { file: "video/mp4", poster: "image/jpeg" }));

  expect([media, losses, all(page, "pic").length, held.size]).toStrictEqual([[], ["Could not export video"], 0, 0]);
});

test.each([
  { address: "image/png", element: still("picture", { file: "image/png" }), error: new TypeError("A fault.") },
  { address: "svg", element: still("drawing"), error: new TypeError("A fault.") },
  { address: "image/png", element: still("picture", { file: "image/png" }), error: new DOMException("Aborted.", "AbortError") },
])("[SLIDE-44] a fault of our own while a picture is drawn is no missing picture: the export fails with it, and holds no address", async ({ address, element, error }) => {
  const { held } = browserWith({ broken: { address, error } });

  await expect(exported(element, "<svg></svg>")).rejects.toThrow(error.message);
  expect(held.size).toBe(0);
});

test("[SLIDE-44] an aborted file read fails the export instead of being dropped as a broken picture", async () => {
  const { held } = browserWith();
  const files = { get: () => Promise.reject(new DOMException("Aborted.", "AbortError")) };

  await expect(exportOf({ files, slide: () => ({ slide: { ...slide, elements: [still("picture", { file: "image/png" })] }, contents: new Map() }) })).rejects.toThrow("Aborted.");
  expect(held.size).toBe(0);
});

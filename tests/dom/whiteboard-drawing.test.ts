import type { ThingOp } from "@agentpages/things";
import { expect, test } from "vitest";
import { inserting, setting } from "../support/drawn-boards.ts";
import { inside } from "../support/opened-view.ts";
import { buttonIn, type Named, nodeOf, one, paintedIn, toldIn, type ViewedBoard, viewBoard, wheel } from "../support/whiteboard-view.ts";

const deleting = (id: string): ThingOp => ({ op: "delete", root: "elements", ids: [id], force: true });

const drawn = async (element: Named): Promise<string> => nodeOf(await viewBoard([element]), element.id).outerHTML;

const at = (...[x, y, w, h]: [number, number, number, number]): Record<string, unknown> => ({ at: [x, y], size: [w, h] });

test.each<[string, Named, string]>([
  ["a note", one("a", "sticky", { at: [10, -20], text: "Hi" }), '<div data-id="a" class="sticky" data-fill="yellow" data-text-size="m" style="margin: -20px 0px 0px 10px; width: 200px; height: 200px;"><p class="words" data-align="center" style="width: 176px; font-size: 20px;">Hi</p></div>'],
  ["a text", one("a", "text", { text: "Hi", "text-size": "xl", color: "red" }), '<div data-id="a" class="text" data-color="red" data-text-size="xl" style="margin: 0px; width: 240px; height: 50px;"><p class="words" data-align="left" style="width: 240px; font-size: 40px;">Hi</p></div>'],
  [
    "a box",
    one("a", "shape", { text: "Hi", "text-size": "s", "text-align": "right", fill: "blue", "stroke-style": "dashed" }),
    '<div data-id="a" class="shape" data-fill="blue" data-color="black" data-stroke-width="medium" data-stroke-style="dashed" data-text-size="s" data-shape="rect" style="margin: 0px; width: 160px; height: 80px;"><p class="words" data-align="right" style="width: 136px; font-size: 14px;">Hi</p></div>',
  ],
  [
    "an ellipse",
    one("a", "shape", { shape: "ellipse", ...at(0, 0, 100, 50) }),
    '<div data-id="a" class="shape" data-fill="none" data-color="black" data-stroke-width="medium" data-stroke-style="solid" data-text-size="m" data-shape="ellipse" style="margin: 0px; width: 100px; height: 50px;"><p class="words" data-align="center" style="width: 76px; font-size: 20px;"></p></div>',
  ],
  [
    "a diamond",
    one("a", "shape", { shape: "diamond", ...at(0, 0, 100, 50) }),
    '<div data-id="a" class="shape" data-fill="none" data-color="black" data-stroke-width="medium" data-stroke-style="solid" data-text-size="m" data-shape="diamond" style="margin: 0px; width: 100px; height: 50px;"><svg width="1" height="1"><path class="stroke" d="M50 0L100 25L50 50L0 25Z"></path></svg><p class="words" data-align="center" style="width: 60px; font-size: 20px;"></p></div>',
  ],
  [
    "a line",
    one("a", "line", { from: { x: 10, y: 20 }, to: { x: 110, y: 20 }, head: "none", "stroke-width": "thin" }),
    '<div data-id="a" class="line" data-color="black" data-stroke-width="thin" data-stroke-style="solid" style="margin: 20px 0px 0px 10px; width: 100px; height: 0px;"><svg width="1" height="1"><path class="reach" d="M0 0L100 0"></path><path class="stroke" d="M0 0L100 0"></path></svg></div>',
  ],
  [
    "an arrow with words",
    one("a", "line", { from: { x: 100, y: 0 }, to: { x: 0, y: 0 }, head: "end", text: "so", "stroke-width": "thick" }),
    '<div data-id="a" class="line" data-color="black" data-stroke-width="thick" data-stroke-style="solid" style="margin: 0px; width: 100px; height: 0px;"><svg width="1" height="1"><path class="reach" d="M100 0L16 0"></path><path class="stroke" d="M100 0L16 0"></path><path class="head" d="M0 0L20 -8.4L20 8.4Z"></path></svg><div class="middle" style="margin: 0px 0px 0px 50px;"><p>so</p></div></div>',
  ],
  [
    "a short arrow both ways",
    one("a", "line", { from: { x: 0, y: 0 }, to: { x: 0, y: 10 }, head: "both" }),
    '<div data-id="a" class="line" data-color="black" data-stroke-width="medium" data-stroke-style="solid" style="margin: 0px; width: 0px; height: 10px;"><svg width="1" height="1"><path class="reach" d="M0 4L0 6"></path><path class="stroke" d="M0 4L0 6"></path><path class="head" d="M0 10L-2.1 5L2.1 5Z"></path><path class="head" d="M0 0L2.1 5L-2.1 5Z"></path></svg></div>',
  ],
  [
    "a line without length",
    one("a", "line", { from: { x: 5, y: 5 }, to: { x: 5, y: 5 }, head: "end", text: "no" }),
    '<div data-id="a" class="line" data-color="black" data-stroke-width="medium" data-stroke-style="solid" style="margin: 5px 0px 0px 5px; width: 0px; height: 0px;"></div>',
  ],
  [
    "a pen stroke",
    one("a", "pen", { at: [100, 100], points: "0,0 10,0 0,10", color: "pink" }),
    '<div data-id="a" class="pen" data-color="pink" data-stroke-width="medium" style="margin: 100px 0px 0px 100px; width: 10px; height: 10px;"><svg width="1" height="1"><path class="reach" d="M0 0Q0 0 5 0Q10 0 10 5L10 10"></path><path class="stroke" d="M0 0Q0 0 5 0Q10 0 10 5L10 10"></path></svg></div>',
  ],
  [
    "a pen stroke of one point",
    one("a", "pen", { points: "3,4" }),
    '<div data-id="a" class="pen" data-color="black" data-stroke-width="medium" style="margin: 4px 0px 0px 3px; width: 0px; height: 0px;"><svg width="1" height="1"><path class="reach" d="M0 0L0 0"></path><path class="stroke" d="M0 0L0 0"></path></svg></div>',
  ],
  ["a picture", one("a", "picture", { file: "none", alt: "Dusk" }), '<div data-id="a" class="picture" data-picture="lost" style="margin: 0px; width: 320px; height: 240px;"><img draggable="false" alt="Dusk"></div>'],
])("[BOARD-16] [BOARD-26] %s is drawn from its properties, with its colours by their names", async (...[, element, html]) => {
  expect(await drawn(element)).toBe(html);
});

const JOINED = [one("a", "shape", at(0, 0, 100, 100)), one("b", "shape", at(300, 0, 100, 100)), one("l", "line", { from: { element: "a" }, to: { element: "b" } })];

const lineIn = (board: ViewedBoard): (string | null | undefined)[] => [nodeOf(board, "l").style.margin, nodeOf(board, "l").querySelector(".stroke")?.getAttribute("d")];

test("[BOARD-19] a line follows what it is bound to, and goes with it", async () => {
  const board = await viewBoard(JOINED);
  const before = lineIn(board);
  await board.edit(setting("b", { at: [500, 0] }));
  const after = lineIn(board);
  await board.edit(deleting("b"));

  expect([before, after]).toStrictEqual([["50px 0px 0px 104px", "M0 0L181.6 0"], ["50px 0px 0px 104px", "M0 0L381.6 0"]]);
  expect([paintedIn(board), toldIn(board)]).toStrictEqual(["a", ["Box"]]);
});

test("[BOARD-17] only what changed is drawn again, and what is written of it alone", async () => {
  const board = await viewBoard([...JOINED, one("s", "sticky", { text: "one" })]);
  const [words, node] = [nodeOf(board, "a").firstElementChild, nodeOf(board, "s")];
  await board.edit(setting("s", { text: "two", fill: "green" }));

  expect(nodeOf(board, "a").firstElementChild).toBe(words);
  expect(nodeOf(board, "s")).toBe(node);
  expect([node.textContent, node.dataset.fill]).toStrictEqual(["two", "green"]);
});

test("[BOARD-17] elements are painted in the order of the board, a group as what it holds", async () => {
  const board = await viewBoard([one("a", "sticky"), { id: "g", kind: "group", holds: [one("b", "sticky"), one("c", "sticky")] }, one("d", "sticky")]);
  const first = [paintedIn(board), toldIn(board)];
  const kept = nodeOf(board, "d");
  await board.edit({ op: "move", root: "elements", ids: ["d"], at: { side: "start" } }, inserting(one("e", "text", { text: "new" })), deleting("a"));
  const second = [paintedIn(board), toldIn(board)];
  await board.edit({ op: "move", root: "elements", ids: ["b"], at: { side: "end" } });

  expect(first).toStrictEqual(["a b c d", ["Note", "Group of 2", "Note", "Note", "Note"]]);
  expect(second).toStrictEqual(["d b c e", ["Note", "Group of 2", "Note", "Note", "Text: new"]]);
  expect([paintedIn(board), toldIn(board)]).toStrictEqual(["d c e b", ["Note", "Group of 1", "Note", "Text: new", "Note"]]);
  expect(nodeOf(board, "d")).toBe(kept);
});

test("[BOARD-17] who does not see the board is told of everything on it in words, what is out of sight too", async () => {
  const board = await viewBoard([
    one("box", "shape", { text: "Draft" }),
    one("round", "shape", { shape: "ellipse" }),
    one("choice", "shape", { shape: "diamond", text: "Is all of this ready to be shown to everyone who is waiting for it?" }),
    one("l1", "line", { from: { element: "box" }, to: { element: "choice" }, head: "end", text: "then" }),
    one("l2", "line", { from: { x: 0, y: 0 }, to: { element: "round" }, head: "none" }),
    one("p", "pen", { points: "0,0" }),
    one("i", "picture", { file: "none", alt: "Dusk" }),
    one("far", "sticky", { at: [100_000, 0], text: "Away" }),
  ]);
  const isWorldTold = inside(board.element, ".world").ariaHidden !== "true";
  buttonIn(board, "actual").click();
  wheel(board, { deltaX: -100_000 });
  await board.edit(setting("box", { text: "Plan" }));

  expect(isWorldTold).toBe(false);
  expect(paintedIn(board)).toContain("(far)");
  expect(toldIn(board)).toStrictEqual([
    "Box: Plan",
    "Ellipse",
    "Diamond: Is all of this ready to be shown to everyone who is waiting for it?",
    "Arrow from Box: Plan to Diamond: Is all of this ready to be shown to everyone who is. then",
    "Line from a point to Ellipse",
    "Drawing",
    "Picture: Dusk",
    "Note: Away",
  ]);
});

const fontOf = (board: ViewedBoard, id: string): (string | boolean | undefined)[] => {
  const words = nodeOf(board, id).querySelector<HTMLElement>(".words");
  return [words?.style.fontSize, words?.classList.contains("tight"), words?.style.maxHeight];
};

test("[BOARD-22] words that do not fit are shown smaller, down to 10, where they are broken and cut off, and nothing is written", async () => {
  const board = await viewBoard([
    one("fits", "sticky", { text: "x".repeat(17) }),
    one("wide", "sticky", { text: "x".repeat(18) }),
    one("high", "sticky", { text: "word ".repeat(40), "text-size": "xl" }),
    one("full", "sticky", { text: "word ".repeat(400) }),
    one("long", "shape", { text: "x".repeat(90) }),
    one("round", "shape", { shape: "ellipse", text: "x".repeat(13) }),
    one("flat", "shape", { shape: "diamond", text: "two words", "text-size": "l" }),
    one("text", "text", { text: "word ".repeat(400) }),
  ]);

  expect(["fits", "wide", "high", "full", "long", "round", "flat", "text"].map((id) => fontOf(board, id))).toStrictEqual([
    ["20px", false, ""],
    ["19px", false, ""],
    ["15px", false, ""],
    ["10px", true, "176px"],
    ["10px", true, "56px"],
    ["18px", false, ""],
    ["21px", false, ""],
    ["20px", false, ""],
  ]);
  expect(board.asked).not.toContain("agentpages/state/commit");
});

test("[BOARD-22] words that are hidden are made to fit when they come into sight, and those that changed at once", async () => {
  const board = await viewBoard([one("a", "sticky"), one("b", "sticky", { at: [9000, 0] })]);
  buttonIn(board, "actual").click();
  wheel(board, { deltaX: -4600 });
  await board.edit(setting("a", { text: "x".repeat(22) }), setting("b", { text: "x".repeat(22) }));
  const hidden = [fontOf(board, "a")[0], fontOf(board, "b")[0]];
  buttonIn(board, "whole").click();

  expect(hidden).toStrictEqual(["16px", "20px"]);
  expect([fontOf(board, "a")[0], fontOf(board, "b")[0]]).toStrictEqual(["16px", "16px"]);
});

test("[BOARD-22] words that are written where the board grows are made to fit at once", async () => {
  const board = await viewBoard([one("a", "sticky")]);
  await board.edit(inserting(one("b", "sticky", { at: [900, 0], text: "x".repeat(22) })));

  expect(fontOf(board, "b")[0]).toBe("16px");
});

test("[BOARD-17] a picture leaves its place empty until it is there, and shows its words only when it cannot be had", async () => {
  const board = await viewBoard([one("a", "picture", { file: "dusk", alt: "Dusk" }), one("b", "picture", { file: "none", alt: "Dawn" })], { files: ["dusk"] });
  const [there, missing] = [nodeOf(board, "a"), nodeOf(board, "b")];
  const before = [there.dataset.picture, missing.dataset.picture];
  inside(there, "img").dispatchEvent(new Event("load"));
  const loaded = there.dataset.picture;
  inside(there, "img").dispatchEvent(new Event("error"));

  expect([...before, loaded, there.dataset.picture, toldIn(board)]).toStrictEqual(["late", "lost", "shown", "lost", ["Picture: Dusk", "Picture: Dawn"]]);
});

test("[BOARD-17] a picture is shown from the files of the page, and stays the same one while it moves", async () => {
  const board = await viewBoard([one("a", "picture", { file: "dusk" }), one("b", "picture", { file: "dusk" })], { files: ["dusk", "dawn"] });
  const image = nodeOf(board, "a").querySelector("img");
  const first = image?.src;
  await board.edit(setting("a", { at: [50, 50], alt: "Dusk" }));
  const moved = nodeOf(board, "a").querySelector("img");
  await board.edit(setting("a", { file: "dawn" }));

  expect(first).toMatch(/^blob:/u);
  expect(nodeOf(board, "b").querySelector("img")?.src).toBe(first);
  expect(moved).toBe(image);
  expect(moved?.alt).toBe("Dusk");
  expect(image?.src).not.toBe(first);
});

const reachOf = async (...elements: Named[]): Promise<string> => inside((await viewBoard(elements)).element, ".world").style.getPropertyValue("--reach");

test("[BOARD-17] nothing is cut off, however far away it is", async () => {
  const reaches = await Promise.all([
    reachOf(one("a", "sticky")),
    reachOf(one("a", "sticky", at(16_284, 0, 100, 100))),
    reachOf(one("a", "sticky", at(16_285, 0, 100, 100))),
    reachOf(one("a", "sticky", at(0, 32_700, 100, 100))),
    reachOf(one("a", "sticky", at(-40_000, 0, 100, 100))),
    reachOf(one("a", "sticky", at(0, -1_000_000, 100, 100)), one("b", "sticky")),
  ]);

  expect(reaches).toStrictEqual(["16384px", "16384px", "32768px", "65536px", "65536px", "1048576px"]);
});

test("[BOARD-19] lines between the same two elements lie beside each other, and the first moves aside when a second comes", async () => {
  const board = await viewBoard(JOINED);
  const alone = nodeOf(board, "l").style.margin;
  await board.edit(inserting(one("back", "line", { from: { element: "b" }, to: { element: "a" } })));

  expect(nodeOf(board, "l").style.margin).not.toBe(alone);
  expect(nodeOf(board, "back").style.margin).not.toBe(nodeOf(board, "l").style.margin);
});

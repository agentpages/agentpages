import { whiteboardType } from "@agentpages/whiteboard";
import { expect, test } from "vitest";
import { click, editFromCorner, hold, letGo, lieUnder, pressInField } from "../support/board-hands.ts";
import { inserting, setting } from "../support/drawn-boards.ts";
import { inside } from "../support/opened-view.ts";
import { showPictures } from "../support/pictures.ts";
import { nodeOf, one, pressOn, type ViewedBoard, viewBoard } from "../support/whiteboard-view.ts";

const note = (id: string, at: [number, number]): ReturnType<typeof one> => one(id, "sticky", { at, size: [100, 100], text: id.toUpperCase() });

const pathsOf = (board: ViewedBoard, id: string): string[] =>
  Array.from(nodeOf(board, id).querySelectorAll("path.stroke, path.head"), (el) => el.getAttribute("d") ?? "");

test("[WHITEBOARD-1] whiteboard type describes the board", () => {
  expect(whiteboardType("<!doctype html>").description).toBe("A board without edges, for notes, diagrams and drawings that people and agents put there together.");
});

test("[BOARD-22] words that fit horizontally or vertically on the edge stay full size, and words shrunk above 10px are not marked tight", async () => {
  const board = await viewBoard([
    one("edge", "sticky", { at: [0, 0], size: [104, 100], text: "ABCDEFGHIJ" }),
    one("mid", "sticky", { at: [200, 0], size: [100, 100], text: "LongerWord" }),
    one("tall", "sticky", { at: [400, 0], size: [100, 50], text: "Hi" }),
  ]);
  const [edgeWords, midWords, tallWords] = [inside(nodeOf(board, "edge"), ".words"), inside(nodeOf(board, "mid"), ".words"), inside(nodeOf(board, "tall"), ".words")];

  expect([edgeWords.style.fontSize, midWords.style.fontSize, midWords.classList.contains("tight"), tallWords.style.fontSize]).toStrictEqual(["16px", "15px", false, "20px"]);
});

test("[WHITEBOARD-2] reordering leaves untouched elements in the DOM without removing them", async () => {
  const board = await viewBoard([note("a", [0, 0]), note("b", [200, 0])]);
  const removed: Node[] = [];
  const observer = new MutationObserver((records) => {
    for (const record of records) removed.push(...record.removedNodes);
  });
  observer.observe(inside(board.element, ".world"), { childList: true });
  await board.edit(inserting(note("c", [400, 0])));
  observer.disconnect();

  expect(removed).toStrictEqual([]);
});

test("[WHITEBOARD-2] diagonal lines with both heads draw exact paths and reverse boxes", async () => {
  const board = await viewBoard([
    one("fwd", "line", { from: { x: 10, y: 20 }, to: { x: 110, y: 120 }, head: "both" }),
    one("rev", "line", { from: { x: 110, y: 120 }, to: { x: 10, y: 20 }, head: "both" }),
  ]);

  expect(pathsOf(board, "fwd")).toStrictEqual([
    "M7.353910524340094 7.353910524340094L92.6460894756599 92.6460894756599",
    "M100 100L86.94680881929634 94.66841486985342L94.66841486985342 86.94680881929634Z",
    "M0 0L13.053191180703667 5.331585130146568L5.331585130146568 13.053191180703667Z",
  ]);
  expect(pathsOf(board, "rev")).toStrictEqual([
    "M92.6460894756599 92.6460894756599L7.353910524340094 7.353910524340094",
    "M0 0L13.053191180703667 5.331585130146568L5.331585130146568 13.053191180703667Z",
    "M100 100L86.94680881929634 94.66841486985342L94.66841486985342 86.94680881929634Z",
  ]);
  expect([nodeOf(board, "rev").style.margin, nodeOf(board, "rev").style.width, nodeOf(board, "rev").style.height]).toStrictEqual(["20px 0px 0px 10px", "100px", "100px"]);
});

test("[WHITEBOARD-2] moving a sticky keeps its words node, editing updates it, and moving a bound target redraws the line", async () => {
  const board = await viewBoard([
    note("a", [0, 0]),
    note("b", [200, 0]),
    one("l", "line", { from: { element: "a" }, to: { element: "b" } }),
    one("free", "line", { from: { x: 0, y: 300 }, to: { x: 100, y: 300 } }),
  ]);
  const [wordsBefore, freeSvgBefore, linePathBefore] = [
    inside(nodeOf(board, "a"), ".words"),
    inside(nodeOf(board, "free"), "svg"),
    inside(nodeOf(board, "l"), "path.stroke").getAttribute("d"),
  ];
  await board.edit(setting("a", { at: [10, 0] }));
  const sameWords = inside(nodeOf(board, "a"), ".words") === wordsBefore;
  const sameFreeSvg = inside(nodeOf(board, "free"), "svg") === freeSvgBefore;
  await board.edit(setting("b", { at: [200, 150] }));
  const linePathAfter = inside(nodeOf(board, "l"), "path.stroke").getAttribute("d");
  await board.edit(setting("a", { text: "NEW" }));

  expect([sameWords, sameFreeSvg, linePathAfter !== linePathBefore, nodeOf(board, "a").textContent]).toStrictEqual([true, true, true, "NEW"]);
});

test("[WHITEBOARD-2] scene stretches only strictly past 16384, hides typed words, and does not transform unmoved lifted elements", async () => {
  const board = await editFromCorner([note("a", [0, 0]), note("b", [20, 20])]);
  const world = inside(board.element, ".world");
  await board.edit(inserting(note("at-edge", [16284, 0])));
  const atEdge = world.style.getPropertyValue("--reach");
  await board.edit(inserting(note("past-edge", [16285, 0])));
  const pastEdge = world.style.getPropertyValue("--reach");
  lieUnder(board, "a");
  hold(board, [[10, 10], [30, 30]]);
  const liftedTransform = [Object.hasOwn(nodeOf(board, "b").dataset, "lifted"), nodeOf(board, "b").style.transform];
  letGo(board, [30, 30]);
  click(board, [30, 30]);
  pressOn("Enter");
  const typedWhile = [Object.hasOwn(nodeOf(board, "a").dataset, "typed"), Object.hasOwn(nodeOf(board, "b").dataset, "typed")];
  pressInField(board, "Escape");

  expect([atEdge, pastEdge, liftedTransform, typedWhile, Object.hasOwn(nodeOf(board, "a").dataset, "typed")]).toStrictEqual([
    "16384px",
    "32768px",
    [true, ""],
    [true, false],
    false,
  ]);
});

test("[BOARD-17] editing a picture alt keeps its existing img src without rewriting it", async () => {
  showPictures();
  const board = await viewBoard([one("p", "picture", { at: [0, 0], size: [100, 100], file: "dusk", alt: "Before" })], { files: ["dusk"] });
  await board.pass();
  const img = inside(nodeOf(board, "p"), "img");
  const mutations: MutationRecord[] = [];
  const observer = new MutationObserver((records) => {
    mutations.push(...records);
  });
  observer.observe(img, { attributes: true, attributeFilter: ["src"] });
  await board.edit(setting("p", { alt: "After" }));
  await board.pass();
  observer.disconnect();

  expect([img.getAttribute("alt"), mutations.length]).toStrictEqual(["After", 0]);
});

test("[WHITEBOARD-1] editing reuses a reading item, while deleting and undoing creates a fresh one", async () => {
  const board = await editFromCorner([note("a", [0, 0])]);
  const oldLi = inside(board.element, ".said").children[0];
  await board.edit(setting("a", { text: "A2" }));
  const reused = inside(board.element, ".said").children[0] === oldLi;
  lieUnder(board, "a");
  click(board, [10, 10]);
  pressOn("Delete");
  pressOn("z", { metaKey: true });

  expect([reused, inside(board.element, ".said").children[0] !== oldLi]).toStrictEqual([true, true]);
});

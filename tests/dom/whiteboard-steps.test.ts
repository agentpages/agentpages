import { expect, test } from "vitest";
import { click, drag, editFromCorner, LINE, lieUnder, outlinesIn, savesOf } from "../support/board-hands.ts";
import { inside } from "../support/opened-view.ts";
import { canvasOf, nodeOf, one, paintedIn, pressOn, toldIn, type ViewedBoard } from "../support/whiteboard-view.ts";
import { clipOn } from "../support/worked-in.ts";

const note = (id: string, x: number): ReturnType<typeof one> => one(id, "sticky", { at: [x, 0], size: [100, 100], text: id.toUpperCase() });

const NOTES = [note("a", 0), note("b", 200), note("c", 400)];

const open = (elements = NOTES): Promise<ViewedBoard> => editFromCorner(elements);

const pick = (board: ViewedBoard, ...ids: string[]): void => {
  for (const [at, id] of ids.entries()) {
    lieUnder(board, id);
    click(board, [0, 0], { shiftKey: at > 0 });
  }
};

const mod = (key: string, how: KeyboardEventInit = {}): void => {
  pressOn(key, { metaKey: true, ...how });
};

const STEPS: readonly [code: string, shiftKey: boolean][] = [
  ["BracketRight", false],
  ["BracketLeft", true],
  ["BracketRight", true],
  ["BracketLeft", false],
  ["BracketLeft", false],
  ["BracketLeft", false],
  ["BracketLeft", true],
];

/** Where each element is that was not there at first, by its words. */
const newIn = (board: ViewedBoard): string[] =>
  Array.from(canvasOf(board).querySelectorAll<HTMLElement>("[data-id]"))
    .filter(({ dataset: { id = "" } }) => id.length > 1)
    .map(({ textContent, style }) => `${textContent} ${style.margin}`);

test("[WHITEBOARD-9] Mod+D puts a copy a little aside, which is selected, as one step", async () => {
  const board = await open();
  pick(board, "a");
  mod("d");
  mod("d");
  await board.pass();
  const made = newIn(board);
  mod("z");

  expect([made, savesOf(board), newIn(board)]).toStrictEqual([["A 16px 0px 0px 16px", "A 32px 0px 0px 32px"], 2, ["A 16px 0px 0px 16px"]]);
});

test("[WHITEBOARD-9] [BOARD-36] a line between copied elements is between the copies", async () => {
  const board = await open([...NOTES, LINE]);
  mod("a");
  mod("d");
  const strokes = Array.from(canvasOf(board).querySelectorAll<HTMLElement>(".line"), ({ style }) => style.margin);

  expect(strokes).toStrictEqual(["50px 0px 0px 104px", "66px 0px 0px 120px"]);
  expect(toldIn(board).filter((told) => told === "Arrow from Note: A to Note: B")).toHaveLength(2);
});

test("[WHITEBOARD-9] a drag with Alt leaves the element and takes a copy along, as one step", async () => {
  const board = await open();
  lieUnder(board, "a");
  drag(board, [[50, 50], [60, 150], [73, 350]], { altKey: true });
  await board.pass();
  const [made, margin] = [newIn(board), nodeOf(board, "a").style.margin];
  mod("z");

  expect([made, margin, savesOf(board), newIn(board)]).toStrictEqual([["A 300px 0px 0px 23px"], "0px", 1, []]);
});

test("[WHITEBOARD-9] [BOARD-36] what is copied from one board is pasted on another, where it was, and then aside", async () => {
  const [from, clipboard] = [await open([...NOTES, LINE]), new Map<string, string>()];
  const nothing = clipOn(document.body, { type: "copy", clipboard });
  pick(from, "a", "b", "l");
  const isCopied = clipOn(document.body, { type: "copy", clipboard });
  const to = await open([note("z", 600)]);
  clipOn(document.body, { type: "paste", clipboard });
  clipOn(document.body, { type: "paste", clipboard });

  expect([nothing, isCopied, clipboard.get("text/plain")]).toStrictEqual([false, true, "A\nB"]);
  expect(newIn(to).filter((made) => /^[AB]/u.test(made))).toStrictEqual(["A 0px", "B 0px 0px 0px 200px", "A 16px 0px 0px 16px", "B 16px 0px 0px 216px"]);
  expect(toldIn(to).filter((told) => told.startsWith("Arrow"))).toStrictEqual(["Arrow from Note: A to Note: B", "Arrow from Note: A to Note: B"]);
});

test("[WHITEBOARD-9] [BOARD-36] a line that is copied without its elements ends where it was", async () => {
  const [board, clipboard] = [await open([...NOTES, LINE]), new Map<string, string>()];
  pick(board, "l");
  clipOn(document.body, { type: "copy", clipboard });
  clipOn(document.body, { type: "paste", clipboard });

  expect(toldIn(board).at(-1)).toBe("Arrow from a point to a point");
});

test("[WHITEBOARD-9] what is cut is gone, and comes to the middle of the view when its place is out of sight", async () => {
  const [from, clipboard] = [await open([...NOTES, note("far", 90_000)]), new Map<string, string>()];
  pick(from, "far");
  const isCut = clipOn(document.body, { type: "cut", clipboard });
  const to = await open();
  clipOn(document.body, { type: "paste", clipboard });

  expect([isCut, paintedIn(from).includes("far")]).toStrictEqual([true, false]);
  expect(newIn(to)).toStrictEqual(["FAR 250px 0px 0px 450px"]);
});

test("[WHITEBOARD-9] plain text is pasted as a note", async () => {
  const board = await open();
  const clipboard = new Map([["text/plain", " One\r\ntwo\n"]]);
  const isTaken = clipOn(document.body, { type: "paste", clipboard });

  expect([isTaken, toldIn(board).at(-1), clipOn(document.body, { type: "paste", clipboard: new Map([["text/plain", "  "]]) })]).toStrictEqual([true, "Note: One\ntwo", false]);
});

test.each(["no JSON", '{"kind":"sticky"}', '[{"kind":"script"}]', '[{"kind":"sticky","set":{"at":["a","b"]}}]'])("[WHITEBOARD-9] [BOARD-36] a clipboard with %s is not pasted", async (held) => {
  const board = await open();
  clipOn(document.body, { type: "paste", clipboard: new Map([["application/x-agentpages-board", held]]) });

  expect(paintedIn(board)).toBe("a b c");
});

test("[WHITEBOARD-9] the clipboard is that of the field while a person types", async () => {
  const board = await open();
  pick(board, "a");
  pressOn("Enter");
  const isTaken = clipOn(inside(board.element, "textarea"), { type: "cut", clipboard: new Map() });

  expect([isTaken, paintedIn(board)]).toStrictEqual([false, "a b c"]);
});

test("[WHITEBOARD-8] elements go a step over or under others, or all the way", async () => {
  const board = await open();
  pick(board, "a");
  const seen = STEPS.map(([code, shiftKey]) => {
    mod("", { code, shiftKey });
    return paintedIn(board);
  });
  await board.pass();

  expect([seen, savesOf(board)]).toStrictEqual([["b a c", "a b c", "b c a", "b a c", "a b c", "a b c", "a b c"], 5]);
});

test("[WHITEBOARD-8] elements are grouped where they are, and move as one until they are ungrouped", async () => {
  const board = await open();
  pick(board, "a", "b");
  mod("g");
  const grouped = [toldIn(board), outlinesIn(board)];
  lieUnder(board, "b");
  drag(board, [[250, 50], [250, 100], [250, 333]]);
  const moved = [nodeOf(board, "a").style.margin, nodeOf(board, "b").style.margin];
  mod("G", { shiftKey: true });
  await board.pass();

  expect(grouped).toStrictEqual([["Group of 2", "Note: A", "Note: B", "Note: C"], ["translate(0px) rotate(0deg)"]]);
  expect(moved).toStrictEqual(["283px 0px 0px", "283px 0px 0px 200px"]);
  expect([toldIn(board), outlinesIn(board), savesOf(board)]).toStrictEqual([["Note: A", "Note: B", "Note: C"], ["translate(0px, 283px) rotate(0deg)", "translate(200px, 283px) rotate(0deg)"], 3]);
});

test("[WHITEBOARD-8] one element is no group", async () => {
  const board = await open();
  pick(board, "a");
  mod("g");
  mod("G", { shiftKey: true });
  await board.pass();

  expect([toldIn(board), savesOf(board)]).toStrictEqual([["Note: A", "Note: B", "Note: C"], 0]);
});

test("[WHITEBOARD-9] a copy of a group is a group, and a copy of what is in a group is in it", async () => {
  const board = await open([{ ...one("g", "group"), holds: NOTES }]);
  pick(board, "a");
  mod("d");
  const whole = toldIn(board);
  pick(board, "a");
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  mod("d");

  expect(whole).toStrictEqual(["Group of 3", "Note: A", "Note: B", "Note: C", "Group of 3", "Note: A", "Note: B", "Note: C"]);
  expect(toldIn(board).slice(0, 5)).toStrictEqual(["Group of 4", "Note: A", "Note: B", "Note: C", "Note: A"]);
});

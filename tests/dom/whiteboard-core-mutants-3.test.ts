import { expect, test } from "vitest";
import { click, editFromCorner, lieUnder, outlinesIn, spokenIn } from "../support/board-hands.ts";
import { inside } from "../support/opened-view.ts";
import { addressed, showPictures } from "../support/pictures.ts";
import { canvasOf, one, paintedIn, pressOn, toldIn, type ViewedBoard } from "../support/whiteboard-view.ts";
import { clipOn } from "../support/worked-in.ts";

const stickyAt = (id: string, left: number): ReturnType<typeof one> => one(id, "sticky", { at: [left, 0], size: [100, 100], text: id.toUpperCase() });

const selectIds = (board: ViewedBoard, ids: readonly string[]): void => {
  ids.forEach((id, index) => {
    lieUnder(board, id);
    click(board, [0, 0], { shiftKey: index > 0 });
  });
};

const chord = (key: string, init?: KeyboardEventInit): void => {
  pressOn(key, { ...init, metaKey: true });
};

const pick = (board: ViewedBoard, ...ids: string[]): void => { selectIds(board, ids); };
const note = stickyAt;
const mod = chord;

const lastNoteLength = (board: ViewedBoard): number => (toldIn(board).at(-1) ?? "").replace("Note: ", "").length;

const pasteBadPic = async (board: ViewedBoard, carried: string): Promise<string> => {
  const clip = new Map([
    ["application/x-agentpages-board", '[{"id":"p","kind":"picture","set":{"at":[0,0],"size":[100,100],"file":"f1","alt":"Bad"}}]'],
    ["application/x-agentpages-board-files", carried],
  ]);
  clipOn(document.body, { type: "paste", clipboard: clip });
  await board.pass();
  return inside(board.element, ".status").textContent;
};

test("[WHITEBOARD-8] ordering, grouping, ungrouping, and deleting announce actions and preserve mixed selection", async () => {
  const board = await editFromCorner([note("a", 0), note("b", 200), note("c", 400)]);
  pressOn("Delete");
  mod("d");
  const idle = spokenIn(board);
  pick(board, "a");
  mod("]", { code: "BracketRight" });
  const fwd = spokenIn(board);
  mod("[", { code: "BracketLeft" });
  const back = spokenIn(board);
  mod("]", { code: "BracketRight", shiftKey: true });
  const front = spokenIn(board);
  mod("[", { code: "BracketLeft", shiftKey: true });
  const rear = spokenIn(board);
  pick(board, "a", "c");
  mod("g");
  const [grouped, orderAfterGroup] = [spokenIn(board), paintedIn(board)];
  pick(board, "a", "b");
  mod("g", { shiftKey: true });
  const [ungrouped, selectedCount] = [spokenIn(board), outlinesIn(board).length];
  pressOn("Delete");

  expect([idle, fwd, back, front, rear, grouped, orderAfterGroup, ungrouped, selectedCount, spokenIn(board), paintedIn(board)]).toStrictEqual([
    "",
    "Brought forward",
    "Sent back",
    "Brought to the front",
    "Sent to the back",
    "Grouped",
    "b a c",
    "Ungrouped",
    3,
    "Deleted",
    "",
  ]);
});

test("[WHITEBOARD-8] reordering to front stays inside group and grouping three elements places group after topmost", async () => {
  const board = await editFromCorner([{ id: "g", kind: "group", holds: [note("a", 0), note("b", 200)] }, note("c", 400)]);
  pick(board, "a");
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  mod("]", { code: "BracketRight", shiftKey: true });
  const inGroupFront = paintedIn(board);
  const board2 = await editFromCorner([note("a", 0), note("b", 200), note("c", 400), note("d", 600), note("e", 800)]);
  pick(board2, "a", "c", "d");
  mod("g");

  expect([inGroupFront, paintedIn(board2)]).toStrictEqual(["b a c", "b a c d e"]);
});

test("[WHITEBOARD-9] duplicating a free-end line shifts both endpoints", async () => {
  const board = await editFromCorner([one("l", "line", { from: { x: 10, y: 20 }, to: { x: 110, y: 120 } })]);
  pick(board, "l");
  mod("d");
  const lines = Array.from(inside(board.element, ".world").querySelectorAll<HTMLElement>(".line"), ({ style }) => [style.margin, style.width, style.height]);

  expect(lines).toStrictEqual([["20px 0px 0px 10px", "100px", "100px"], ["36px 0px 0px 26px", "100px", "100px"]]);
});

test("[WHITEBOARD-9] clipboard sets board type, announces paste, handles non-text elements, CR, long text, empty group, and null data", async () => {
  const board = await editFromCorner([one("p", "picture", { at: [0, 0], size: [100, 100], file: "f1", alt: "Pic" }), one("l", "line", { from: { x: 0, y: 0 }, to: { x: 50, y: 50 } })]);
  const clip = new Map<string, string>();
  pick(board, "p");
  clipOn(document.body, { type: "copy", clipboard: clip });
  const [hasType, plainPic] = [clip.has("application/x-agentpages-board"), clip.get("text/plain")];
  clipOn(document.body, { type: "paste", clipboard: new Map([["text/plain", "  a\rb  "]]) });
  const [pastedSaid, crNote] = [spokenIn(board), toldIn(board).at(-1)];
  clipOn(document.body, { type: "paste", clipboard: new Map([["text/plain", "x".repeat(4005)]]) });
  const longLen = lastNoteLength(board);
  clipOn(document.body, { type: "paste", clipboard: new Map([["application/x-agentpages-board", '[{"id":"g","kind":"group"}]']]) });
  const hasGroup = toldIn(board).includes("Group of 0");
  clipOn(document.body, { type: "paste", clipboard: new Map([["application/x-agentpages-board", '[{"id":"l2","kind":"line","set":{"from":{"x":10,"y":10},"to":{"x":60,"y":60}}}]']]) });
  const badJsonPaste = clipOn(document.body, { type: "paste", clipboard: new Map([["application/x-agentpages-board", "no JSON"]]) });
  const nullPaste = !document.body.dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData: null }));
  const groupOverlap = await editFromCorner([note("a", 0)]);
  clipOn(document.body, { type: "paste", clipboard: new Map([["application/x-agentpages-board", '[{"id":"g","kind":"group","holds":[{"id":"c","kind":"sticky","set":{"at":[0,0],"size":[100,100],"text":"C"}}]}]']]) });
  const shiftedChild = inside(groupOverlap.element, ".world").querySelectorAll<HTMLElement>("[data-id]")[1]?.style.margin;

  expect([hasType, plainPic, pastedSaid, crNote, longLen, hasGroup, badJsonPaste, nullPaste, shiftedChild]).toStrictEqual([true, "", "Pasted", "Note: a\nb", 4000, true, false, false, "16px 0px 0px 16px"]);
});

test("[BOARD-37] carried files copy two distinct pictures and grouped pictures across boards", async () => {
  showPictures();
  const from = await editFromCorner(
    [one("p1", "picture", { at: [0, 0], size: [100, 100], file: "f1", alt: "One" }), { id: "g", kind: "group", holds: [one("p2", "picture", { at: [200, 0], size: [100, 100], file: "f2", alt: "Two" })] }],
    { files: ["f1", "f2"], person: 2 },
  );
  await from.pass();
  const twoClip = new Map<string, string>();
  pick(from, "p1", "p2");
  clipOn(document.body, { type: "copy", clipboard: twoClip });
  const to = await editFromCorner([]);
  clipOn(document.body, { type: "paste", clipboard: twoClip });
  await to.pass();
  const texts = await Promise.all(Array.from(to.element.querySelectorAll<HTMLImageElement>("img"), ({ src }) => Promise.resolve(addressed.get(src)?.text())));

  expect(texts).toStrictEqual(["f1", "f2"]);
});

test("[BOARD-37] carried files handle missing files and malformed carried payloads", async () => {
  const noFiles = await editFromCorner([one("p", "picture", { at: [0, 0], size: [100, 100], file: "missing", alt: "Missing" })], { lacks: "files" });
  const missingClip = new Map<string, string>();
  pick(noFiles, "p");
  clipOn(document.body, { type: "copy", clipboard: missingClip });
  const badBoard = await editFromCorner([]);
  const n1 = await pasteBadPic(badBoard, "{}");
  const n2 = await pasteBadPic(badBoard, '{"from":123,"files":"bad"}');
  const n3 = await pasteBadPic(badBoard, '{"from":"x","files":[{"id":"f1","name":"a.png","mimeType":"image/png","blob":"!!!"}]}');
  const n4 = await pasteBadPic(badBoard, '{"from":"x","files":[{"id":"f1","name":"a.png","mimeType":"image/png","blob":[]}]}');

  expect([missingClip.get("application/x-agentpages-board-files")?.includes('"files":[]'), n1, n2, n3, n4]).toStrictEqual([
    true,
    "A picture could not be copied here.",
    "A picture could not be copied here.",
    "A picture could not be copied here.",
    "A picture could not be copied here.",
  ]);
});

test("[WHITEBOARD-8] grouping requires two elements, places the group at the top member, and ungrouping removes the group", async () => {
  const board = await editFromCorner([note("z", 0), note("a", 150), note("b", 300), note("c", 450), note("d", 600)]);
  pick(board, "a");
  mod("g");
  await board.pass();
  const singleSpoken = spokenIn(board);
  pick(board, "a", "b");
  mod("g");
  await board.pass();
  const grouped = [toldIn(board), paintedIn(board)];
  mod("g", { shiftKey: true });
  await board.pass();
  const ungrouped = [toldIn(board), paintedIn(board)];
  pick(board, "c");
  pressOn("Delete");
  await board.pass();

  expect([singleSpoken, grouped, ungrouped, paintedIn(board)]).toStrictEqual([
    "Note: A, selected",
    [["Note: Z", "Group of 2", "Note: A", "Note: B", "Note: C", "Note: D"], "z a b c d"],
    [["Note: Z", "Note: A", "Note: B", "Note: C", "Note: D"], "z a b c d"],
    "z a b d",
  ]);
});

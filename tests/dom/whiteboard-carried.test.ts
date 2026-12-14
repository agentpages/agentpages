import { expect, test } from "vitest";
import { editBoard, goToCorner, LINE } from "../support/board-hands.ts";
import type { Viewing } from "../support/opened-view.ts";
import { addressed, showPictures } from "../support/pictures.ts";
import { canvasOf, one, pressOn, toldIn, type ViewedBoard } from "../support/whiteboard-view.ts";
import { clipOn } from "../support/worked-in.ts";

const FILES = "application/x-agentpages-board-files";

const picture = (id: string, file: string): ReturnType<typeof one> => one(id, "picture", { at: [0, id === "b" ? 400 : 0], size: [100, 100], file, alt: file });

interface Opening extends Viewing {
  elements?: ReturnType<typeof one>[];
  files?: string[];
}

const open = async ({ elements = [], ...viewing }: Opening): Promise<ViewedBoard> => {
  const board = await editBoard(elements, viewing);
  goToCorner(board);
  return board;
};

/** What a clipboard holds of everything on a board that another person had open. */
const copied = async (opening: Opening): Promise<Map<string, string>> => {
  showPictures();
  const [board, clipboard] = [await open({ person: 2, ...opening }), new Map<string, string>()];
  await board.pass();
  pressOn("a", { metaKey: true });
  clipOn(document.body, { type: "copy", clipboard });
  return clipboard;
};

/** The same clipboard with something else in the file `dusk`. */
const withOtherFile = (clipboard: Map<string, string>): Map<string, string> => new Map([...clipboard, [FILES, (clipboard.get(FILES) ?? "").replace(btoa("dusk"), btoa("dawn"))]]);

const paste = async (board: ViewedBoard, clipboard: Map<string, string>): Promise<void> => {
  clipOn(document.body, { type: "paste", clipboard });
  await board.pass();
  await board.pass();
};

const pasteOnAnother = async (clipboard: Map<string, string>, viewing: Opening = {}): Promise<ViewedBoard> => {
  const board = await open(viewing);
  await paste(board, clipboard);
  return board;
};

/** The words of each picture, and what is in its file. */
const shownIn = (board: ViewedBoard): Promise<string[]> =>
  Promise.all(Array.from(canvasOf(board).querySelectorAll("img"), async ({ alt, src }) => `${alt}: ${(await addressed.get(src)?.text()) ?? "none"}`));

const statusOf = ({ element }: ViewedBoard): string | undefined => element.querySelector(".status")?.textContent;

const putsOf = ({ asked }: ViewedBoard): number => asked.filter((method) => method === "agentpages/files/put").length;

test("[BOARD-37] a picture that is pasted on another page brings its file, once for all that show it", async () => {
  const clipboard = await copied({ elements: [picture("a", "dusk"), picture("b", "dusk"), LINE], files: ["dusk"] });
  const board = await pasteOnAnother(clipboard);

  expect([await shownIn(board), putsOf(board), statusOf(board)]).toStrictEqual([["dusk: dusk", "dusk: dusk"], 1, ""]);
  expect(toldIn(board)).toStrictEqual(["Picture: dusk", "Picture: dusk", "Arrow from Picture: dusk to Picture: dusk"]);
});

test("[BOARD-37] a picture in a group brings its file too", async () => {
  const clipboard = await copied({ elements: [{ ...one("g", "group"), holds: [picture("a", "dusk"), one("n", "sticky")] }], files: ["dusk"] });
  const board = await pasteOnAnother(clipboard);

  expect([await shownIn(board), toldIn(board)]).toStrictEqual([["dusk: dusk"], ["Group of 2", "Picture: dusk", "Note"]]);
});

test("[BOARD-37] a file that is there already is not copied, and one that only has its id stays as it is", async () => {
  const clipboard = await copied({ elements: [picture("a", "dusk")], files: ["dusk"] });
  const other = withOtherFile(clipboard);
  const board = await pasteOnAnother(clipboard, { elements: [picture("b", "dusk")], files: ["dusk"] });
  const same = [await shownIn(board), putsOf(board)];
  await paste(board, other);

  expect(same).toStrictEqual([["dusk: dusk", "dusk: dusk"], 0]);
  expect([await shownIn(board), putsOf(board)]).toStrictEqual([["dusk: dusk", "dusk: dusk", "dusk: dawn"], 1]);
});

test("[BOARD-37] a picture that is pasted on the board it is from asks for nothing", async () => {
  showPictures();
  const [board, clipboard] = [await open({ elements: [picture("a", "gone")] }), new Map<string, string>()];
  pressOn("a", { metaKey: true });
  for (const type of ["copy", "paste"] as const) clipOn(document.body, { type, clipboard });

  expect([await shownIn(board), putsOf(board), statusOf(board)]).toStrictEqual([["gone: none", "gone: none"], 0, ""]);
});

test.each<[string, Opening, Viewing]>([
  ["whose file was not there", {}, {}],
  ["that the Store does not take", { files: ["dusk"] }, { refuses: ["agentpages/files/put"] }],
  ["on a page without files", { files: ["dusk"] }, { lacks: "files" }],
])("[BOARD-37] a picture %s is shown by its words, and the person is told until their next change", async (...[, from, to]) => {
  const clipboard = await copied({ elements: [picture("a", "dusk")], ...from });
  const board = await pasteOnAnother(withOtherFile(clipboard), { files: ["dusk"], elements: [picture("b", "dusk")], ...to });
  const pasted = Array.from(canvasOf(board).querySelectorAll<HTMLElement>(".picture"), ({ dataset }) => dataset.picture).at(-1);
  const told = statusOf(board);
  pressOn("Backspace");

  expect([pasted, told, statusOf(board)]).toStrictEqual(["lost", "A picture could not be copied here.", ""]);
});

test.each(["", "no JSON", "null", "[]", '{"from":1,"files":1}', '{"from":"x","files":[1,{"id":"dusk","name":"a","mimeType":"b","blob":"%"},{"id":"dusk","name":"a","blob":"ZA=="}]}'])("[BOARD-37] the pictures are pasted without their files when the clipboard has %s for those", async (files) => {
  const clipboard = await copied({ elements: [picture("a", "dusk"), picture("b", "dawn")], files: ["dusk", "dawn"] });
  const board = await pasteOnAnother(new Map([...clipboard, [FILES, files]]));

  expect([await shownIn(board), putsOf(board), statusOf(board)]).toStrictEqual([["dusk: none", "dawn: none"], 0, "2 pictures could not be copied here."]);
});

import { expect, onTestFinished, test, vi } from "vitest";
import { editing, MAX_UPDATE_BYTES, page, press, savedIn, type } from "../support/doc-editor.ts";
import { answeredAll, insert } from "../support/doc-saves.ts";

/** Makes each reading of the clock half a second later than the one before, as on a machine that is slow to write a change in parts. */
const slowToWrite = (): void => {
  let now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => (now += 500));
  onTestFinished(() => { clock.mockRestore(); });
};

test("[LIVE-12] [LIVE-18] one change that is larger than the Store takes is saved in updates that it takes, and undone at once, however long its parts take to write", async () => {
  const editor = editing(["a|"]);
  slowToWrite();
  insert(editor, "b".repeat(3 * MAX_UPDATE_BYTES));
  editor.timers.advance(250);
  await answeredAll(editor, 10);

  expect(editor.sent.map(({ update }) => update.length).filter((size) => size > MAX_UPDATE_BYTES)).toStrictEqual([]);
  expect(savedIn(editor)).toBe(`a${"b".repeat(3 * MAX_UPDATE_BYTES)}`);
  press(editor, "Ctrl-z");
  expect(page(editor)).toStrictEqual(["a|"]);
});

test("[LIVE-18] one undo takes back the parts of a change, and not what was typed a while before it", async () => {
  const editor = editing(["a|"]);
  await type(editor, "x");
  slowToWrite();
  insert(editor, "b".repeat(3 * MAX_UPDATE_BYTES));
  press(editor, "Ctrl-z");

  expect(page(editor)).toStrictEqual(["ax|"]);
});

test("[LIVE-18] an undo separates a new large insert from the edit before the undone one", () => {
  const editor = editing(["a|"]);
  insert(editor, "X");
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 600);
  onTestFinished(() => { clock.mockRestore(); });
  insert(editor, "b".repeat(12_000));
  press(editor, "Ctrl-z");
  expect(page(editor)).toStrictEqual(["aX|"]);

  insert(editor, "c".repeat(12_000));
  press(editor, "Ctrl-z");
  expect(page(editor)).toStrictEqual(["aX|"]);
});

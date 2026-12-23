import { passForYjs } from "../support/doc-company.ts";
import { expect, test } from "vitest";
import { editing, type Editor, others, page, press, removeFirst, savedIn, type, typeLast } from "../support/doc-editor.ts";
import { removeBlock } from "../support/prose-live.ts";
import { caretAfter, click } from "../support/doc-caret.ts";
import { suggesting } from "../support/suggesting.ts";
import { notingUncaught } from "../support/uncaught.ts";

/** One act of a person, long enough after the one before it to be undone alone. */
const alone = (editor: Editor, act: (editor: Editor) => void): void => {
  passForYjs(1000);
  act(editor);
};

const undo = (editor: Editor): void => { press(editor, "Ctrl-z"); };

const indent = ({ view }: Editor): void => { view.dispatch(view.state.tr.setNodeAttribute(0, "depth", Number(view.state.doc.child(0).attrs.depth) + 1)); };

test("[DOC-56] a person can undo what they did to a block that came back by undo and that others removed since", () => {
  const uncaught: unknown[] = [];
  notingUncaught(uncaught);
  const editor = editing(["a", "b"]);
  [indent, removeFirst, undo, indent, undo, typeLast].forEach((act) => { alone(editor, act); });
  savedIn(editor);
  others(editor, (body) => { removeBlock(body, 0); });
  [undo, undo, undo].forEach((act) => { alone(editor, act); });

  expect(uncaught).toStrictEqual([]);
  expect(page(editor).map((line) => line.replaceAll("|", ""))).toStrictEqual(["b"]);
});

test("[DOC-56] [DOC-67] a person undoes their decision on a suggestion alone, and the suggestion is back", async () => {
  const editor = await suggesting("We ship");
  caretAfter(editor, "ship");
  await type(editor, " soon");
  alone(editor, (accepting) => { click(accepting, "Accept all"); });
  const accepted = editor.element.querySelectorAll("ins").length;
  alone(editor, undo);

  expect([accepted, [...editor.element.querySelectorAll("ins")].map(({ textContent }) => textContent), page(editor)]).toStrictEqual([0, [" soon"], ["We ship soon|"]]);
});

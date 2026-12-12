import { passForYjs } from "../support/doc-company.ts";
import { expect, onTestFinished, test } from "vitest";
import { editing, type Editor, others, page, press, savedIn } from "../support/doc-editor.ts";
import { removeBlock } from "../support/prose-live.ts";
import { notingUncaught } from "../support/uncaught.ts";

/** One act of a person, long enough after the one before it to be undone alone. */
const alone = (editor: Editor, act: (editor: Editor) => void): void => {
  passForYjs(1000);
  act(editor);
};

const undo = (editor: Editor): void => { press(editor, "Ctrl-z"); };

const indent = ({ view }: Editor): void => { view.dispatch(view.state.tr.setNodeAttribute(0, "depth", Number(view.state.doc.child(0).attrs.depth) + 1)); };

const removeFirst = ({ view }: Editor): void => { view.dispatch(view.state.tr.delete(0, view.state.doc.child(0).nodeSize)); };

const typeLast = ({ view }: Editor): void => { view.dispatch(view.state.tr.insertText("z", view.state.doc.content.size - 1)); };

test("[DOC-56] a person can undo what they did to a block that came back by undo and that others removed since", () => {
  const uncaught: unknown[] = [];
  onTestFinished(notingUncaught(uncaught));
  const editor = editing(["a", "b"]);
  [indent, removeFirst, undo, indent, undo, typeLast].forEach((act) => { alone(editor, act); });
  savedIn(editor);
  others(editor, (body) => { removeBlock(body, 0); });
  [undo, undo, undo].forEach((act) => { alone(editor, act); });

  expect(uncaught).toStrictEqual([]);
  expect(page(editor).map((line) => line.replaceAll("|", ""))).toStrictEqual(["b"]);
});

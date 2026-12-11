import { EditorState, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type * as Y from "yjs";
import type { DocStatus } from "../session/types.js";
import { caretIn, placeCaret } from "./caret.js";
import { keys } from "./keys/keymap.js";
import { isForeign, openState } from "./live/live.js";
import { markdown } from "./rules.js";
import { schema } from "./schema/schema.js";
import type { StatusLine } from "./status.js";

/** An editor and what it shows. */
export interface Editor {
  view: EditorView;
  line: StatusLine;
  random: () => number;
  body: Y.XmlFragment | null;
  status: DocStatus;
  /** Whether a person can type. */
  typable: boolean;
}

/** What an editor shows before its document was read. */
export const blank = (): EditorState => EditorState.create({ schema });

const tell = ({ view: { state }, line, body, status }: Editor): void => {
  line.show(state.doc, { ...status, loaded: body !== null, foreign: isForeign(state) });
};

/** Shows a document in place of the one before, which the person may be in the middle of. */
const open = (editor: Editor, body: Y.XmlFragment): void => {
  const { view, random } = editor;
  const caret = caretIn(view.state);
  const telling = new Plugin({
    view: () => ({
      update: () => {
        tell(editor);
      },
    }),
  });
  const emptied = (): void => {
    if (editor.body === body) open(editor, body);
  };
  editor.body = body;
  view.updateState(openState(body, { random, emptied, plugins: [markdown(), ...keys(), telling] }));
  view.dispatch(placeCaret(view.state, caret));
};

/** Shows a document as it is now. */
export const show = (editor: Editor, { body, status }: Pick<Editor, "body" | "status">): void => {
  const typable = body !== null && !status.readOnly;
  editor.status = status;
  if (body !== null && body !== editor.body) open(editor, body);
  if (editor.typable !== typable) editor.view.setProps({ editable: () => typable });
  editor.typable = typable;
  tell(editor);
};

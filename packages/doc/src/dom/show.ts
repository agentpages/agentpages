import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type * as Y from "yjs";
import type { DocStatus } from "../session/types.js";
import { caretIn, placeCaret } from "./caret.js";
import { keys } from "./keys/keymap.js";
import { isForeign, openState } from "./live/live.js";
import { markdown } from "./rules.js";
import { typing } from "./props.js";
import type { StatusLine } from "./status.js";

/** What shows a document, and says how it is. */
export interface Showing {
  view: EditorView;
  line: StatusLine;
  random: () => number;
  /** The most bytes of one change that the Store takes. */
  most: number;
}

/** Shows a document in place of the one before, which the person may be in the middle of. */
const open = ({ view, random, most }: Showing, [text, telling]: [Y.Text, Plugin]): void => {
  const caret = caretIn(view.state);
  view.updateState(openState({ text, most }, { random, plugins: [markdown(), ...keys(), telling] }));
  view.dispatch(placeCaret(view.state, caret));
};

/** Shows a document as it is, each time that it is told. */
export const createShow = (showing: Showing): ((body: Y.Text | null, status: DocStatus) => void) => {
  const { view, line } = showing;
  let shown: Y.Text | null | undefined;
  let tell: () => void;
  const telling = new Plugin({
    view: () => ({
      update: () => {
        tell();
      },
    }),
  });
  return (body, status) => {
    tell = () => {
      line.show(view.state.doc, { ...status, loaded: body !== null, foreign: isForeign(view.state) });
    };
    if (body !== null && body !== shown) open(showing, [body, telling]);
    shown = body;
    view.setProps(typing(body !== null && !status.readOnly));
    tell();
  };
};

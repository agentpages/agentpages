import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type * as Y from "yjs";
import type { DocStatus } from "../session/types.js";
import type { Behavior } from "./behavior.js";
import { caretIn, placeCaret } from "./caret.js";
import type { EditorFrame } from "./frame.js";
import { isForeign, openState } from "./live/live.js";
import { pluginsOf } from "./plugins.js";
import { typing } from "./props.js";

/** What shows a document, and says how it is. */
export interface Showing extends Behavior, EditorFrame {
  view: EditorView;
  /** The most bytes of one change that the Store takes. */
  most: number;
}

/** Shows a document in place of the one before, which the person may be in the middle of. */
const open = ({ view, ...behavior }: Omit<Showing, "most">, [bound, telling]: [Parameters<typeof openState>[0], Plugin]): void => {
  const caret = caretIn(view.state);
  view.updateState(openState(bound, { random: behavior.random, plugins: [...pluginsOf(behavior, view.state), telling] }));
  view.dispatch(placeCaret(view.state, caret));
};

/** Shows a document as it is, each time that it is told. */
export const createShow = (showing: Showing): ((body: Y.Text | null, status: DocStatus) => void) => {
  const { view, line, look, most } = showing;
  let shown: Y.Text | null | undefined;
  /** The document that the last change was too large for. */
  let unchanged: EditorView["state"]["doc"] | undefined;
  let tell: () => void;
  const telling = new Plugin({
    view: () => ({
      update: () => {
        tell();
      },
    }),
  });
  const stopped = (): void => {
    unchanged = view.state.doc;
    tell();
  };
  return (body, status) => {
    tell = () => {
      line.show(view.state.doc, { ...status, loaded: body !== null, foreign: isForeign(view.state), stopped: view.state.doc === unchanged });
    };
    if (body !== null && body !== shown) open(showing, [{ text: body, most, stopped }, telling]);
    shown = body;
    const typable = body !== null && !status.readOnly;
    view.setProps(typing(typable));
    if (body !== null) look.show(body, typable);
    tell();
  };
};

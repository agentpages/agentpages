import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type * as Y from "yjs";
import type { DocStatus } from "../session/types.js";
import { caretIn, placeCaret } from "./caret.js";
import { isForeign, openState } from "./live/live.js";
import type { Look } from "./menus/look.js";
import { type Abilities, pluginsOf } from "./plugins.js";
import { typing } from "./props.js";
import type { StatusLine, Telling } from "./status.js";

/** What shows a document, and says how it is. */
export interface Showing extends Abilities {
  view: EditorView;
  line: StatusLine;
  look: Look;
  /** The most bytes of one change that the Store takes. */
  most: number;
}

/** Shows a document in place of the one before, which the person may be in the middle of. */
const open = ({ view, ...abilities }: Showing, [bound, telling]: [Parameters<typeof openState>[0], Plugin]): void => {
  const caret = caretIn(view.state);
  view.updateState(openState(bound, { random: abilities.random, plugins: [...pluginsOf(abilities, view.state), telling] }));
  view.dispatch(placeCaret(view.state, caret));
};

/** Shows a document as it is, each time that it is told. */
export type Show = (body: Y.Text | null, status: DocStatus) => void;

export const createShow = (showing: Showing): Show => {
  const { view, line, look, most } = showing;
  let shown: Y.Text | null | undefined;
  /** The document that the last change was too large for, and what of it was. */
  let unchanged: { doc: EditorView["state"]["doc"]; unit: Telling["stopped"] } | undefined;
  let tell: () => void;
  const telling = new Plugin({
    view: () => ({
      update: () => {
        tell();
      },
    }),
  });
  const stopped = (unit: Telling["stopped"]): void => {
    unchanged = { doc: view.state.doc, unit };
  };
  return (body, status) => {
    tell = () => {
      line.show(view.state.doc, { ...status, loaded: body !== null, foreign: isForeign(view.state), stopped: view.state.doc === unchanged?.doc ? unchanged.unit : undefined });
    };
    if (body !== null && body !== shown) open(showing, [{ text: body, most, stopped }, telling]);
    shown = body;
    const typable = body !== null && !status.readOnly;
    view.setProps(typing(typable));
    if (body !== null) look.show(body, typable);
    tell();
  };
};

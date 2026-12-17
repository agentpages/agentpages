import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type * as Y from "yjs";
import type { DocStatus } from "../session/types.js";
import type { Abilities } from "./behavior.js";
import { type Bound, isForeign } from "./live/live.js";
import type { Look } from "./menus/look.js";
import { openIn } from "./opening.js";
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

/** Shows a document as it is, each time that it is told. */
export type Show = (body: Y.Text | null, status: DocStatus) => void;

export const createShow = (showing: Showing): Show => {
  const { view, line, look, most } = showing;
  let shown: Y.Text | null | undefined;
  /** What was last too large to be done, and the document it left as it was. */
  let refused: { what: Telling["stopped"]; doc: EditorView["state"]["doc"] } | undefined;
  let tell: () => void;
  const telling = new Plugin({
    view: () => ({
      update: () => {
        tell();
      },
    }),
  });
  const stopped: Bound["stopped"] = (what) => {
    refused = { what, doc: view.state.doc };
    tell();
  };
  return (body, status) => {
    tell = () => {
      line.show(view.state.doc, { ...status, loaded: body !== null, foreign: isForeign(view.state), stopped: view.state.doc === refused?.doc ? refused.what : undefined });
    };
    if (body !== null && body !== shown) openIn(showing, [{ text: body, most, stopped }, telling]);
    shown = body;
    const typable = body !== null && !status.readOnly;
    view.setProps(typing(typable));
    if (body !== null) look.show(body, typable);
    tell();
  };
};

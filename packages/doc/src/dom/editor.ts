import type { ClientPorts } from "@agentpages/client";
import type * as Y from "yjs";
import { EditorState, Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { createDocSession } from "../session/session.js";
import type { DocPorts, DocSession, DocStatus } from "../session/types.js";
import { caretIn, placeCaret } from "./caret.js";
import { holdWhileComposing } from "./composing.js";
import { DEPTH_STYLES } from "./depths.js";
import { keys } from "./keys/keymap.js";
import { watchLeaving } from "./leaving.js";
import { isForeign, openState } from "./live/live.js";
import { PROPS } from "./props.js";
import { markdown } from "./rules.js";
import { schema } from "./schema/schema.js";
import { createStatusLine, type StatusLine } from "./status.js";

/** What an editor works with: what its session does, and a source of random numbers for the ids of blocks. */
export type EditorPorts = DocPorts & Pick<ClientPorts, "random">;

export interface DocEditor extends Pick<DocSession, "close" | "flush"> {
  view: EditorView;
}

interface Editor {
  view: EditorView;
  line: StatusLine;
  random: () => number;
  body: Y.XmlFragment | null;
  status: DocStatus;
  typable: boolean;
}

const tell = ({ view: { state }, line, body, status }: Editor): void => {
  line.show(state.doc, { ...status, loaded: body !== null, foreign: isForeign(state) });
};

/** Shows a document in place of the one before, which an editor may be in the middle of. */
const open = (editor: Editor, body: Y.XmlFragment): void => {
  const { view, random } = editor;
  const caret = caretIn(view.state);
  const telling = new Plugin({ view: () => ({ update: () => { tell(editor); } }) });
  const emptied = (): void => {
    if (editor.body === body) open(editor, body);
  };
  editor.body = body;
  view.updateState(openState(body, { random, emptied, plugins: [markdown(), ...keys(), telling] }));
  view.dispatch(placeCaret(view.state, caret));
};

const show = (editor: Editor, { body, status }: Pick<Editor, "body" | "status">): void => {
  const { view } = editor;
  const isTypable = body !== null && !status.readOnly;
  editor.status = status;
  if (body !== null && body !== editor.body) open(editor, body);
  if (editor.typable !== isTypable) view.setProps({ editable: () => isTypable });
  editor.typable = isTypable;
  tell(editor);
};

const statusIn = (element: Element): HTMLElement => {
  const line = element.ownerDocument.createElement("p");
  line.setAttribute("role", "status");
  return line;
};

const stylesIn = (element: Element): Element => {
  const styles = element.ownerDocument.createElement("style");
  styles.textContent = DEPTH_STYLES;
  return styles;
};

/** Fills an element with the editor of a page's document, and with what there is to say about it. */
export const mountDocEditor = (element: Element, { random, ...ports }: EditorPorts): DocEditor => {
  const { timers } = ports;
  const session = createDocSession(ports);
  const view = new EditorView(element, { ...PROPS, state: EditorState.create({ schema }), editable: () => false });
  const said = statusIn(element);
  element.append(stylesIn(element), said);
  const line = createStatusLine(said, timers);
  const editor: Editor = { view, line, random, body: null, status: { saved: true, current: false, readOnly: false }, typable: false };
  holdWhileComposing(view.dom, { session, timers });
  watchLeaving(session);
  session.watch((body, status) => {
    show(editor, { body, status });
  });
  return {
    view,
    flush: session.flush,
    close: () => {
      session.close();
      line.close();
      view.destroy();
      element.replaceChildren();
    },
  };
};

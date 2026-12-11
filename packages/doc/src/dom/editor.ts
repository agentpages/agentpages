import { EditorView } from "prosemirror-view";
import { createDocSession } from "../session/session.js";
import type { DocPorts, DocSession } from "../session/types.js";
import { depthStyles } from "./depths.js";
import { keys } from "./keys/keymap.js";
import { watchLeaving } from "./leaving.js";
import { linkViews, openingLinks } from "./links.js";
import { marksOf, PROPS } from "./props.js";
import { markdown } from "./rules.js";
import { createStatusLine } from "./status.js";

export interface EditorPorts extends Omit<DocPorts, "plugins"> {
  /** Opens a link that the person clicked. */
  openLink: (url: string) => void;
}

/** Fills an element with the editor of a page's document, and with what there is to say about it. */
export const mountDocEditor = (element: Element, ports: EditorPorts): DocSession => {
  const { maxTreeDepth } = ports.limits;
  const session = createDocSession({ ...ports, plugins: [markdown(), ...keys(maxTreeDepth)] });
  const dispatchTransaction: EditorView["dispatch"] = (transaction) => {
    session.dispatch(transaction);
  };
  const [styles, line] = [element.ownerDocument.createElement("style"), element.ownerDocument.createElement("p")];
  styles.textContent = depthStyles(maxTreeDepth);
  line.setAttribute("role", "status");
  const handleDOMEvents = openingLinks(ports.openLink);
  const view = new EditorView(element, { ...PROPS, handleDOMEvents, state: session.editor(), dispatchTransaction });
  element.append(styles, line);
  const statusLine = createStatusLine(line, ports.timers);
  watchLeaving(session);
  let loaded = false;
  session.watch((editor, status) => {
    loaded ||= status.current;
    const editable = loaded && !status.readOnly;
    view.setProps({ state: editor, editable: () => editable, nodeViews: linkViews(editable), decorations: marksOf(status.refused) });
    statusLine.show(editor.doc, { status, loaded, focused: view.hasFocus() });
  });
  return {
    ...session,
    close: () => {
      session.close();
      statusLine.close();
      view.destroy();
      element.replaceChildren();
    },
  };
};

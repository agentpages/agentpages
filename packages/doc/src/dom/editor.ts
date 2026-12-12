import { EditorView } from "prosemirror-view";
import { createDocSession } from "../session/session.js";
import type { DocPorts, DocSession } from "../session/types.js";
import type { Behavior } from "./behavior.js";
import { holdWhileComposing } from "./composing.js";
import { addFrame } from "./frame.js";
import { watchLeaving } from "./leaving.js";
import { blank, PROPS } from "./props.js";
import { createShow } from "./show.js";

/** What an editor works with: what its session does, a source of random numbers for the ids of blocks, and what opens a link. */
export interface EditorPorts extends DocPorts, Behavior {}

export interface DocEditor extends Pick<DocSession, "close" | "flush"> {
  view: EditorView;
}

/** Fills an element with the editor of a page's document, and with what there is to say about it. */
export const mountDocEditor = (element: Element, { state, timers, access, maxUpdateBytes, ...behavior }: EditorPorts): DocEditor => {
  const session = createDocSession({ state, timers, access, maxUpdateBytes });
  const view = new EditorView(element, { ...PROPS, state: blank() });
  const { line, look } = addFrame(element, { editor: view.dom, timers });
  holdWhileComposing(view.dom, { session, timers });
  watchLeaving(session);
  session.watch(createShow({ ...behavior, view, line, look, most: maxUpdateBytes }));
  return {
    view,
    flush: () => {
      session.flush();
    },
    close: () => {
      session.close();
      line.close();
      look.close();
      view.destroy();
      element.replaceChildren();
    },
  };
};

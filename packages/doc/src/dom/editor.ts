import type { ClientPorts } from "@agentpages/client";
import { EditorView } from "prosemirror-view";
import { createDocSession } from "../session/session.js";
import type { DocPorts, DocSession } from "../session/types.js";
import { holdWhileComposing } from "./composing.js";
import { addFrame } from "./frame.js";
import { watchLeaving } from "./leaving.js";
import { blank, propsOf } from "./props.js";
import { createShow } from "./show.js";
import { createStatusLine } from "./status.js";

/** What an editor works with: what its session does, a source of random numbers for the ids of blocks, and what opens a link. */
export interface EditorPorts extends DocPorts, Pick<ClientPorts, "random"> {
  /** Opens a link that the person clicked. */
  openLink: (url: string) => void;
}

export interface DocEditor extends Pick<DocSession, "close" | "flush"> {
  view: EditorView;
}

/** Fills an element with the editor of a page's document, and with what there is to say about it. */
export const mountDocEditor = (element: Element, { random, openLink, ...ports }: EditorPorts): DocEditor => {
  const session = createDocSession(ports);
  const view = new EditorView(element, { ...propsOf(openLink), state: blank() });
  const line = createStatusLine(addFrame(element), ports.timers);
  holdWhileComposing(view.dom, { session, timers: ports.timers });
  watchLeaving(session);
  session.watch(createShow({ view, line, random, most: ports.state.limits.maxUpdateBytes }));
  return {
    view,
    flush: () => {
      session.flush();
    },
    close: () => {
      session.close();
      line.close();
      view.destroy();
      element.replaceChildren();
    },
  };
};

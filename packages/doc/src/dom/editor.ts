import type { Files, Identity } from "@agentpages/client";
import { EditorView } from "prosemirror-view";
import type { DocPorts, DocSession } from "../session/types.js";
import { createShelf } from "../shelf/shelf.js";
import { addFrame } from "./frame.js";
import type { Behavior } from "./plugins.js";
import { PROPS } from "./props.js";
import { blank, type Editor } from "./show.js";
import { createTabList } from "./tabs/list.js";
import { openTabs } from "./tabs/open.js";

/** What an editor works with: what its session does, who reads, a source of random numbers for ids, and what opens a link. */
export interface EditorPorts extends DocPorts, Behavior {
  identity?: Identity;
  files?: Files;
}

export interface DocEditor extends Pick<DocSession, "close" | "flush"> {
  view: EditorView;
}

/** Fills an element with the editor of a page's document, its tabs, and what there is to say about it. */
export const mountDocEditor = (element: Element, { state, timers, identity, files, ...behavior }: EditorPorts): DocEditor => {
  const shelf = createShelf({ state, ...(identity === undefined ? {} : { identity }) });
  const view = new EditorView(element, { ...PROPS, state: blank(), editable: () => false });
  const filing = files && { files, random: behavior.random, open: (tab: string) => { open.go(tab); } };
  const frame = addFrame(element, { editor: view.dom, timers, state, shelf, tab: () => open.tab(), ...(filing === undefined ? {} : { files: filing }) });
  const editor: Editor = { ...behavior, chipSetup: { shelf, random: behavior.random, openTab: (tab) => { open.go(tab); } }, view, ...frame, body: null, status: { saved: true, current: false, readOnly: false }, typable: false };
  const tabs = createTabList(element, { shelf, random: behavior.random, timers, open: (tab) => { open.go(tab); } });
  const open = openTabs(editor, { ports: { state, timers }, shelf, opened: (tab) => { tabs.show(tab); } });
  tabs.show(open.tab());
  return {
    view,
    flush: open.flush,
    close: () => {
      [open, shelf, tabs, frame.line, frame.look, frame.history].forEach((part) => { part.close(); });
      view.destroy();
      element.replaceChildren();
    },
  };
};

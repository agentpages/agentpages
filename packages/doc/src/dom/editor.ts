import { EditorView } from "prosemirror-view";
import type { DocPorts, DocSession } from "../session/types.js";
import { createShelf } from "../shelf/shelf.js";
import type { Behavior } from "./behavior.js";
import { addFrame } from "./frame.js";
import { blank, PROPS } from "./props.js";
import { reviewed, reviewOver, type ReviewSources } from "./review/ports.js";
import { createShow } from "./show.js";
import { createTabList } from "./tabs/list.js";
import { openTabs } from "./tabs/open.js";

/** What an editor works with: what its session does, who reads, a source of random numbers for ids, and what opens a link. */
export interface EditorPorts extends DocPorts, Behavior, ReviewSources {
  /** The tab to open first. */
  first: string;
}

export interface DocEditor extends Pick<DocSession, "close" | "flush"> {
  view: EditorView;
}

/** Fills an element with the editor of a page's document, its tabs, and what there is to say about it. */
export const mountDocEditor = (element: Element, { state, timers, access, identity, threads, first, ...behavior }: EditorPorts): DocEditor => {
  const { random, files } = behavior;
  const shelf = createShelf({ state, access, ...(identity && { identity }) });
  const view = new EditorView(element, {
    ...PROPS,
    state: blank(),
    dispatchTransaction: (asked) => { view.updateState(view.state.apply(reviewed(view.state, { asked, random }))); },
  });
  const go = (tab: string): void => { open.go(tab); };
  const reviewing = reviewOver(view, { threads, identity, shelf, tabs: () => open });
  const { history, ...frame } = addFrame(element, { editor: view.dom, timers, state, shelf, tab: () => open.tab(), ...(files && { files: { files, random, open: go } }) });
  const show = createShow({ ...behavior, ...reviewing.ports, chipSetup: { shelf, random, openTab: go }, view, most: state.limits.maxUpdateBytes, ...frame });
  const tabs = createTabList(element, { shelf, random, timers, open: go });
  const open = openTabs({ view, show }, { ports: { state, timers, access }, shelf, first, opened: (tab) => { tabs.show(tab); } });
  tabs.show(open.tab());
  return {
    view,
    flush: open.flush,
    close: () => {
      [reviewing, open, shelf, tabs, frame.line, frame.look, history].forEach((part) => { part.close(); });
      view.destroy();
      element.replaceChildren();
    },
  };
};

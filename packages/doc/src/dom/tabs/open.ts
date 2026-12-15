import { type Cancel, MAIN } from "@agentpages/protocol";
import type { EditorView } from "prosemirror-view";
import { createDocSession } from "../../session/session.js";
import type { DocPorts, DocSession } from "../../session/types.js";
import type { Shelf } from "../../shelf/shelf.js";
import { renamedChips } from "../chips/chips.js";
import { holdWhileComposing } from "../composing.js";
import { watchLeaving } from "../leaving.js";
import { blank } from "../props.js";
import type { Show } from "../show.js";

/** The tab that is open in an editor, whose text its session keeps. */
export interface OpenTab {
  tab: () => string;
  /** Saves the tab that is open, and opens another one. */
  go: (tab: string) => void;
  flush: () => void;
  close: () => void;
}

interface Open {
  tab: string;
  session: DocSession;
  stop: Cancel;
}

/** An editor, and what shows a document in it. */
interface Shown {
  view: EditorView;
  show: Show;
}

const opened = ({ show }: Shown, { ports, tab }: { ports: DocPorts; tab: string }): Open => {
  const session = createDocSession(ports, tab);
  return { tab, session, stop: session.watch(show) };
};

/** Saves a tab that is left, and closes its session once nothing of it is left to save. */
const left = ({ session, stop }: Open): void => {
  stop();
  session.flush();
  session.watch((_body, { saved, readOnly }) => {
    if (saved || readOnly) session.close();
  });
};

/** A session that is always that of the tab that is open. */
const sessionOf = (open: { now: Open }): DocSession => ({
  watch: (listen) => open.now.session.watch(listen),
  hold: () => open.now.session.hold(),
  flush: () => {
    open.now.session.flush();
  },
  close: () => {
    open.now.stop();
    open.now.session.close();
  },
});

interface Tabs {
  ports: DocPorts;
  shelf: Shelf;
  /** The tab to open first. */
  first: string;
  /** Hears of each tab that is opened after it. */
  opened: (tab: string) => void;
}

/** Opens a tab of a document in an editor, and the others when asked, saving each one that is left. */
export const openTabs = (editor: Shown, { ports, shelf, first, opened: told }: Tabs): OpenTab => {
  const { view } = editor;
  const open = { now: opened(editor, { ports, tab: first }) };
  const session = sessionOf(open);
  const go = (tab: string): void => {
    if (tab === open.now.tab) return;
    left(open.now);
    view.updateState(blank());
    open.now = opened(editor, { ports, tab });
    told(tab);
  };
  holdWhileComposing(view.dom, { session, timers: ports.timers });
  watchLeaving(session);
  const stopNames = shelf.watch(() => {
    view.dispatch(renamedChips(view.state.tr));
    if (!shelf.names().tabs.some(({ id }) => id === open.now.tab)) go(MAIN);
  });
  return {
    tab: () => open.now.tab,
    go,
    flush: () => {
      session.flush();
    },
    close: () => {
      stopNames();
      session.close();
    },
  };
};

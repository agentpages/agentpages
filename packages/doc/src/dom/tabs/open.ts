import { type Cancel, MAIN } from "@agentpages/protocol";
import { createDocSession } from "../../session/session.js";
import type { DocPorts, DocSession } from "../../session/types.js";
import type { Shelf } from "../../shelf/shelf.js";
import { renamedChips } from "../chips/chips.js";
import { holdWhileComposing } from "../composing.js";
import { watchLeaving } from "../leaving.js";
import { type Editor, show, unshown } from "../show.js";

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

const watched = (editor: Editor, session: DocSession): Cancel =>
  session.watch((body, status) => {
    show(editor, { body, status });
  });

const opened = (editor: Editor, { ports, tab }: { ports: DocPorts; tab: string }): Open => {
  const session = createDocSession(ports, tab);
  return { tab, session, stop: watched(editor, session) };
};

const left = ({ session, stop }: Open): void => {
  stop();
  session.flush();
  session.close();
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

/** Opens the first tab of a document in an editor, and the others when asked, saving each one that is left. `opened` hears of each. */
export const openTabs = (editor: Editor, { ports, shelf, opened: told }: { ports: DocPorts; shelf: Shelf; opened: (tab: string) => void }): OpenTab => {
  const open = { now: opened(editor, { ports, tab: MAIN }) };
  const session = sessionOf(open);
  const go = (tab: string): void => {
    if (tab === open.now.tab) return;
    left(open.now);
    unshown(editor);
    open.now = opened(editor, { ports, tab });
    told(tab);
  };
  holdWhileComposing(editor.view.dom, { session, timers: ports.timers });
  watchLeaving(session);
  const stopNames = shelf.watch(() => {
    editor.view.dispatch(renamedChips(editor.view.state.tr));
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

import type { Author } from "@agentpages/prose";
import type { Identity, Threads } from "@agentpages/client";
import type { DocNames, ViewThreads } from "@agentpages/protocol";
import type { EditorView } from "prosemirror-view";
import type { DocSession, DocStatus } from "../../session/types.js";
import type { Shelf } from "../../shelf/shelf.js";
import type { OpenTab } from "../tabs/open.js";
import type { ReviewPorts } from "./review.js";
import { type ThreadPorts, reviewing } from "./state.js";

export { reviewed } from "./suggesting.js";

/** What the editor reviews with, where the host has it: the threads on the words, and who the person is. */
export interface ReviewSources {
  threads?: Threads;
  identity?: Identity;
}

/** A document that can be saved at once, and says when it is. */
type Saving = Pick<DocSession, "flush" | "watch">;

/** Runs once everything typed is saved. */
const whenSaved = (session: Saving, run: () => void): void => {
  const waiting = { done: false, stop: (): void => {} };
  waiting.stop = session.watch((_, { saved }: DocStatus) => {
    if (!saved || waiting.done) return;
    waiting.done = true;
    queueMicrotask(() => { waiting.stop(); });
    run();
  });
};

/** What an editor with tabs reviews with. */
interface Reviewed {
  threads: Threads | undefined;
  identity: Identity | undefined;
  shelf: Shelf;
  tabs: () => OpenTab;
}

const namesFor = (shelf: Shelf): DocNames => {
  const { viewer, ...names } = shelf.names();
  return { ...names, me: viewer?.id ?? "" };
};

/** Section 4.8 of the spec: the editor tells the host of the letters a person comments on, and of their tab, once they are saved. */
const commentingOf = (threads: Threads, { shelf, tabs, heard }: Pick<Reviewed, "shelf" | "tabs"> & { heard: Heard }): ThreadPorts => ({
  names: () => namesFor(shelf),
  told: () => heard.threads,
  compose: (chosen) => {
    const tab = tabs().tab();
    tabs().flush();
    whenSaved(tabs(), () => { threads.compose({ ...chosen, tab }); });
  },
  select: (threadId) => { threads.select(threadId); },
});

/** Who the person is, who suggests as an author when signed in. */
const authorOf = (identity: Identity | undefined): (() => Promise<Author | undefined>) | undefined =>
  identity &&
  (async () => {
    const got = await identity.get();
    return got.ok && got.value !== null ? { id: got.value.id, ...(got.value.name === undefined ? {} : { name: got.value.name }) } : undefined;
  });

/** What the host last said of the threads, for an editor that opens a document after it said it. */
interface Heard {
  threads?: ViewThreads;
}

/** Tells the editor which threads the host says are open, as it says it. A thread that is chosen in another tab opens that tab. */
const listen = (view: EditorView, { threads, shelf, tabs, heard }: Pick<Reviewed, "shelf" | "tabs"> & { threads: Threads; heard: Heard }): (() => void) =>
  threads.watch((told) => {
    const isChosen = told.selected !== undefined && told.selected !== heard.threads?.selected;
    heard.threads = told;
    view.dispatch(reviewing(view.state.tr, { threads: told }));
    if (isChosen && shelf.names().tabs.some(({ id }) => id === told.tab)) tabs().go(String(told.tab));
  });

/** What reviewing needs of an editor and of the host it is in, until it is closed. */
export const reviewOver = (view: EditorView, { threads, identity, ...around }: Reviewed): { ports: ReviewPorts; close: () => void } => {
  const heard: Heard = {};
  const identify = authorOf(identity);
  const stop = threads && listen(view, { threads, heard, ...around });
  return {
    ports: { ...(threads && { commenting: commentingOf(threads, { heard, ...around }) }), ...(identify && { identify }) },
    close: () => stop?.(),
  };
};

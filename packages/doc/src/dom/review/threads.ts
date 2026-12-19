import { type Commented, threadsOf } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorProps, type EditorView } from "prosemirror-view";
import type * as Y from "yjs";
import { chosenLetters } from "./letters.js";
import { type ThreadPorts, REVIEW, type Reviewing, changeIn, reviewOf } from "./state.js";

/** Where a comment goes: the text it is on, and who tells the host of it. */
export interface CommentPorts {
  text: Y.Text;
  commenting?: ThreadPorts;
  /** What to comment on, when that is not what is selected. */
  on?: Commented | undefined;
}

/** The open threads on some letters, or on a cell or a block as a whole. */
const openOn = (node: Node, open: readonly string[]): string[] => threadsOf(node).filter((thread) => open.includes(thread));

const openIn = (state: EditorState): readonly string[] => reviewOf(state).threads?.open ?? [];

/** The words and the cells of open threads, marked, and those of the chosen one most. */
const highlights = (state: EditorState): DecorationSet => {
  const [open, selected] = [openIn(state), reviewOf(state).threads?.selected];
  const decorations: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    const shown = openOn(node, open);
    if (shown.length === 0) return;
    const look = { class: shown.some((thread) => thread === selected) ? "thread chosen" : "thread" };
    const end = pos + node.nodeSize;
    decorations.push(node.isInline ? Decoration.inline(pos, end, look) : Decoration.node(pos, end, look));
  });
  return DecorationSet.create(state.doc, decorations);
};

/** Brings the words of the chosen thread into sight. */
const reveal = (view: EditorView): void => {
  view.dom.querySelector(".thread.chosen")?.scrollIntoView({ block: "nearest" });
};

/** The thread that a click at a position chooses: one on the letters there, or on what holds them. */
const threadAt = (state: EditorState, pos: number): string | undefined => {
  const $pos = state.doc.resolve(pos);
  const around = Array.from({ length: $pos.depth }, (_, at) => $pos.node($pos.depth - at));
  return [$pos.nodeAfter, $pos.nodeBefore, ...around].flatMap((node) => (node === null ? [] : openOn(node, openIn(state))))[0];
};

/** Whether a block as a whole has an open thread, which a click on it chooses. */
export const hasThread = (state: EditorState, block: Node): boolean => openOn(block, openIn(state)).length > 0;

/** How the person comments, once the host shows threads. */
export const commentingNow = (state: EditorState, { commenting }: CommentPorts): ThreadPorts | undefined => (reviewOf(state).threads === undefined ? undefined : commenting);

/** Lets the person write a comment on what they chose, where the host shows threads. */
export const compose = (view: EditorView, ports: CommentPorts): boolean => {
  const commenting = commentingNow(view.state, ports);
  if (commenting === undefined) return false;
  const { text, on } = ports;
  const chosen = chosenLetters(view.state, { text, on, names: commenting.names() });
  if (chosen !== undefined) commenting.compose(chosen);
  return chosen !== undefined;
};

/** Choosing a thread by a click on its words, and commenting by the keys. */
const choosing = (ports: CommentPorts, { select }: ThreadPorts): EditorProps => ({
  handleKeyDown: (view, { key, altKey, ctrlKey, metaKey }) => altKey && (ctrlKey || metaKey) && key.toLowerCase() === "m" && compose(view, ports),
  handleClick: (view, pos) => {
    const thread = threadAt(view.state, pos);
    if (thread !== undefined) select(thread);
    return false;
  },
});

/** Shows the threads the host says are open on their words. Pressing those words chooses their thread. */
export const threads = (ports: CommentPorts, kept: Reviewing): Plugin<Reviewing> =>
  new Plugin<Reviewing>({
    key: REVIEW,
    state: {
      init: () => ({ ...kept, threads: ports.commenting?.told() }),
      apply: (edit, review) => ({ ...review, ...changeIn(edit) }),
    },
    props: { decorations: highlights, ...(ports.commenting && choosing(ports, ports.commenting)) },
    view: (opened) => {
      reveal(opened);
      return {
        update: (view, before) => {
          if (reviewOf(view.state).threads?.selected !== reviewOf(before).threads?.selected) reveal(view);
        },
      };
    },
  });

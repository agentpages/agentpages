import { type Commented, coversIn } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type * as Y from "yjs";
import { chosenLetters } from "./letters.js";
import { type ThreadPorts, REVIEW, type Reviewing, reviewOf } from "./state.js";

/** Where a comment goes: the text it is on, and who tells the host of it. */
export interface CommentPorts {
  text: Y.Text;
  commenting?: ThreadPorts;
  /** What to comment on, when that is not what is selected. */
  on?: Commented | undefined;
}

const threadsOn = (node: Node): string[] => coversIn(node).filter(({ kind }) => kind === "comment").map(({ fields }) => String(fields.thread));

/** The open threads on some letters, or on a cell or a block as a whole. */
const openOn = (node: Node, { threads }: Reviewing): string[] => threadsOn(node).filter((thread) => threads?.open.includes(thread) === true);

/** The words and the cells of open threads, marked, and those of the chosen one most. */
const highlights = (state: EditorState): DecorationSet => {
  const review = reviewOf(state);
  const decorations: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    const open = openOn(node, review);
    if (open.length === 0) return;
    const look = { class: open.includes(String(review.threads?.selected)) ? "thread chosen" : "thread" };
    const end = pos + node.nodeSize;
    decorations.push(node.isInline ? Decoration.inline(pos, end, look) : Decoration.node(pos, end, look));
  });
  return DecorationSet.create(state.doc, decorations);
};

const elementAt = (view: EditorView, { pos, node }: { pos: number; node: Node }): Element | null => {
  const shown = node.isInline ? view.domAtPos(pos + 1).node : view.nodeDOM(pos);
  return shown instanceof Element ? shown : (shown?.parentElement ?? null);
};

/** Brings the words of the chosen thread into sight. */
const reveal = (view: EditorView): void => {
  const selected = reviewOf(view.state).threads?.selected;
  const found: { pos: number; node: Node }[] = [];
  view.state.doc.descendants((node, pos) => {
    if (selected !== undefined && threadsOn(node).includes(selected)) found.push({ pos, node });
  });
  const [first] = found;
  if (first !== undefined) elementAt(view, first)?.scrollIntoView({ block: "nearest" });
};

/** The thread that a click at a position chooses: one on the letters there, or on what holds them. */
const threadAt = (state: EditorState, pos: number): string | undefined => {
  const $pos = state.doc.resolve(pos);
  const around = Array.from({ length: $pos.depth }, (_, at) => $pos.node($pos.depth - at));
  return [$pos.nodeAfter, $pos.nodeBefore, ...around].flatMap((node) => (node === null ? [] : openOn(node, reviewOf(state))))[0];
};

/** Whether a block as a whole has an open thread, which a click on it chooses. */
export const hasThread = (state: EditorState, block: Node): boolean => openOn(block, reviewOf(state)).length > 0;

/** Lets the person write a comment on what they chose, where the host shows threads. */
/** How the person comments, once the host shows threads. */
export const commentingNow = (state: EditorState, { commenting }: CommentPorts): ThreadPorts | undefined => (reviewOf(state).threads === undefined ? undefined : commenting);

export const compose = (view: EditorView, ports: CommentPorts): boolean => {
  const commenting = commentingNow(view.state, ports);
  if (commenting === undefined) return false;
  const { text, on } = ports;
  const chosen = chosenLetters(view.state, { text, on, names: commenting.names() });
  if (chosen !== undefined) commenting.compose(chosen);
  return chosen !== undefined;
};

const isChange = (value: unknown): value is Partial<Reviewing> => typeof value === "object" && value !== null;

/** Shows the threads the host says are open on their words. Pressing those words chooses their thread. */
export const threads = (ports: CommentPorts, kept: Reviewing): Plugin<Reviewing> =>
  new Plugin<Reviewing>({
    key: REVIEW,
    state: {
      init: () => {
        const told = ports.commenting?.told();
        return told === undefined ? kept : { ...kept, threads: told };
      },
      apply: (edit, review) => {
        const changed: unknown = edit.getMeta(REVIEW);
        return isChange(changed) ? { ...review, ...changed } : review;
      },
    },
    props: {
      decorations: highlights,
      handleKeyDown: (view, { key, altKey, ctrlKey, metaKey }) => altKey && (ctrlKey || metaKey) && key.toLowerCase() === "m" && compose(view, ports),
      handleClick: (view, pos) => {
        const thread = threadAt(view.state, pos);
        if (thread !== undefined) ports.commenting?.select(thread);
        return false;
      },
    },
    view: (opened) => {
      reveal(opened);
      return {
        update: (view, before) => {
          if (reviewOf(view.state).threads?.selected !== reviewOf(before).threads?.selected) reveal(view);
        },
      };
    },
  });

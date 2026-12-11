import { FRAGMENT, schema } from "@agentpages/prose";
import { undo, ySyncPlugin, yUndoPlugin } from "@tiptap/y-tiptap";
import { joinBackward, splitBlock } from "prosemirror-commands";
import type { Node } from "prosemirror-model";
import { type Command, EditorState, TextSelection } from "prosemirror-state";
import { EditorView, type NodeView } from "prosemirror-view";
import * as Y from "yjs";

/** Where the bytes of other people come from, to a Yjs document. */
const NETWORK = "network";

const shownIn = (tag: string) => (): { dom: HTMLElement; contentDOM: HTMLElement } => {
  const dom = document.createElement(tag);
  return { dom, contentDOM: dom };
};

const line = (): NodeView => ({ dom: document.createElement("hr") });

const VIEWS = {
  nodeViews: { textblock: shownIn("p"), divider: line, pending: line },
  markViews: Object.fromEntries(Object.keys(schema.marks).map((name) => [name, shownIn("span")])),
};

const isWordless = (block: unknown): block is Y.XmlElement => block instanceof Y.XmlElement && block.nodeName === "textblock" && block.length === 0;

/** Whoever makes a block also makes its one text, so that two people who type in it type into the same one. */
const givingText = (yjs: Y.Doc, act: () => void): void => {
  const fragment = yjs.getXmlFragment(FRAGMENT);
  const before = new Set<unknown>(fragment.toArray());
  act();
  yjs.transact(() => {
    for (const block of fragment.toArray()) if (isWordless(block) && !before.has(block)) block.insert(0, [new Y.XmlText()]);
  });
};

/** What a person does at a place in their document. The numbers are any: they are made to fit. */
export interface Act {
  kind: keyof typeof ACTS;
  at: number;
  size: number;
}

/** A person with a document open in an editor. */
export interface Editor {
  /** What the person sees. */
  doc: () => Node;
  /** Does something as the person. `letters` is what they type. */
  act: (act: Act, letters: string) => void;
  /** Takes an update of the Store. */
  hear: (update: Uint8Array) => void;
  /** All that the person did since this was last asked, as one update. Nothing when they did nothing. */
  said: () => Uint8Array | undefined;
  close: () => void;
}

interface Doing extends Act {
  letters: string;
}

const textblocks = (doc: Node): { node: Node; pos: number }[] => {
  const found: { node: Node; pos: number }[] = [];
  doc.forEach((node, pos) => {
    if (node.isTextblock) found.push({ node, pos });
  });
  return found;
};

const selecting = ({ doc, tr }: EditorState, { at, size }: Act): TextSelection | undefined => {
  const all = textblocks(doc);
  const block = all[at % Math.max(1, all.length)];
  if (block === undefined) return undefined;
  const start = (at * 7) % (block.node.content.size + 1);
  return TextSelection.create(tr.doc, block.pos + 1 + start, block.pos + 1 + Math.min(block.node.content.size, start + size));
};

/** A command run where an act says. */
const there =
  (make: (act: Doing) => Command) =>
  (act: Doing): Command =>
  (state, dispatch) => {
    const selection = selecting(state, act);
    return selection !== undefined && make(act)(state.apply(state.tr.setSelection(selection)), dispatch);
  };

const onBlock =
  (change: (act: Doing, block: Node) => Record<string, unknown>) =>
  (act: Doing): Command =>
    there(() => (state, dispatch) => {
      const { $from } = state.selection;
      dispatch?.(state.tr.setNodeMarkup($from.before(), null, { ...$from.parent.attrs, ...change(act, $from.parent) }));
      return true;
    })(act);

const posOf = (doc: Node, index: number): number => doc.children.slice(0, index).reduce((pos, { nodeSize }) => pos + nodeSize, 0);

const moved = ({ at, size }: Doing): Command => (state, dispatch) => {
  const from = at % Math.max(1, state.doc.childCount);
  const block = state.doc.maybeChild(from);
  if (block === null) return false;
  const start = posOf(state.doc, from);
  const tr = state.tr.delete(start, start + block.nodeSize);
  dispatch?.(tr.insert(posOf(tr.doc, size), block));
  return true;
};

/** Pastes a block with the id of another. Its words are others, so that every letter is typed once. */
const pasted = ({ at }: Doing): Command => (state, dispatch) => {
  const block = state.doc.maybeChild(at % Math.max(1, state.doc.childCount));
  if (block === null) return false;
  dispatch?.(state.tr.insert(0, block.type.create(block.attrs, block.isTextblock ? schema.text("copy") : null)));
  return true;
};

const ACTS = {
  type: there(({ letters }) => (state, dispatch) => {
    dispatch?.(state.tr.insertText(letters));
    return true;
  }),
  erase: there(() => (state, dispatch) => {
    dispatch?.(state.tr.deleteSelection());
    return true;
  }),
  bold: there(() => (state, dispatch) => {
    const { from, to } = state.selection;
    dispatch?.(state.tr.addMark(from, to, schema.mark("bold")));
    return true;
  }),
  split: there(() => splitBlock),
  join: (act: Doing) => there(() => joinBackward)({ ...act, at: act.at - (act.at % 7), size: 0 }),
  kind: onBlock(({ size }) => ({ kind: ["paragraph", "bullet", "quote", "code"][size % 4] })),
  indent: onBlock((_act, { attrs }) => ({ depth: Number(attrs.depth) + 1 })),
  move: moved,
  paste: pasted,
  add: ({ letters, at }: Doing): Command => (state, dispatch) => {
    dispatch?.(state.tr.insert(posOf(state.doc, at % (state.doc.childCount + 1)), schema.nodes.textblock.create(null, schema.text(letters))));
    return true;
  },
  undo: (): Command => (state) => undo(state) === true,
};

/** Every kind of act. */
export const KINDS_OF_ACTS: Act["kind"][] = ["type", "erase", "bold", "split", "join", "kind", "indent", "move", "paste", "add", "undo"];

/** Opens an editor on a live document, the way a browser does. */
export const editing = (state: Uint8Array | undefined, client: number): Editor => {
  const yjs = new Y.Doc();
  if (state !== undefined) Y.applyUpdate(yjs, state, NETWORK);
  yjs.clientID = client;
  const unsent: Uint8Array[] = [];
  yjs.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin !== NETWORK) unsent.push(update);
  });
  const plugins = [ySyncPlugin(yjs.getXmlFragment(FRAGMENT), { onInvalidContent: () => {} }), yUndoPlugin({ protectedNodes: new Set(["textblock"]) })];
  const view = new EditorView(document.createElement("div"), { state: EditorState.create({ schema, plugins }), ...VIEWS });
  return {
    doc: () => view.state.doc,
    act: (act, letters) => {
      givingText(yjs, () => {
        ACTS[act.kind]({ ...act, letters })(view.state, view.dispatch);
      });
    },
    hear: (update) => {
      Y.applyUpdate(yjs, update, NETWORK);
    },
    said: () => {
      const all = unsent.splice(0);
      return all.length === 0 ? undefined : Y.mergeUpdates(all);
    },
    close: () => {
      view.destroy();
    },
  };
};

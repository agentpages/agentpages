import { blockOf, differenceOf, readOr, type Run, runsIn, stepWritten, Unreadable } from "@agentpages/prose";
import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { ReplaceStep } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import * as Y from "yjs";
import { schema } from "../schema/schema.js";
import { advanced, type Anchor, anchorOf, caretKept, type Events } from "./caret-kept.js";

/**
 * The origin of what the editor writes into the text, and the key of what the binding knows: whether the text holds
 * what this editor cannot show, so that it shows no more of it.
 */
export const BINDING: PluginKey<boolean> = new PluginKey<boolean>();

/** The runs of a text, and an empty paragraph for a text that has none. */
const shownIn = (text: Y.Text): Run[] => {
  const runs = runsIn(text);
  return runs.length === 0 ? [{ marker: null, ops: [], start: 0 }] : runs;
};

const made = (nodes: readonly Node[]): Node => schema.node("doc", null, nodes);

const blocksOf = (runs: readonly Run[]): Node[] => runs.map((run) => blockOf(run, schema));

/** The document of a text, as this editor shows it, or why it cannot when the text holds what this editor does not know. */
export const documentOf = (text: Y.Text): Node | Unreadable => readOr(() => made(blocksOf(shownIn(text))));

/** Where what a change of the letters and markers of the text touched begins and ends, as it is after it. */
const changedIn = ({ delta }: Y.YEvent<Y.AbstractType<unknown>>): number[] => {
  const places: number[] = [];
  let at = 0;
  for (const { retain = 0, insert, delete: removed = 0, attributes } of delta) {
    const length = retain + (typeof insert === "string" ? insert.length : Number(insert !== undefined));
    if (attributes !== undefined || insert !== undefined || removed > 0) places.push(at, at + length);
    at += length;
  }
  return places;
};

/** The place of a marker whose attributes changed. One that is gone is among the letters and markers that changed. */
const markedIn = ({ target }: Y.YEvent<Y.AbstractType<unknown>>, runs: readonly Run[]): number[] => runs.flatMap(({ marker, start }) => (marker === target ? [start] : []));

/** The first and the last places of the text that a change touched, as they are after it. */
const touchedIn = (events: Events, runs: readonly Run[]): [number, number] => {
  const places = events.flatMap((event) => (event.target instanceof Y.Text ? changedIn(event) : markedIn(event, runs)));
  return [Math.min(...places), Math.max(...places)];
};

/** The run that a place of the text is in. */
const runAt = (runs: readonly Run[], at: number): number => runs.findLastIndex(({ start }) => start <= at);

/** Replaces what differs between what is at a position of the editor and what a node holds. */
const contentReplaced = (tr: Transaction, [from, was, now]: [number, Fragment, Node]): void => {
  const difference = differenceOf(was, now.content);
  if (difference !== null) tr.step(new ReplaceStep(from + difference.start, from + difference.was, now.slice(difference.start, difference.now)));
};

/** Makes a block of the editor another of the same type: its attributes, then what differs of its letters. */
const blockReplaced = (tr: Transaction, [pos, at, now]: [number, number, Node]): void => {
  const was = tr.doc.child(at);
  if (!was.hasMarkup(now.type, now.attrs)) tr.setNodeMarkup(pos, now.type, now.attrs);
  contentReplaced(tr, [pos + 1, was.content, now]);
};

const typesOf = (nodes: readonly Node[]): string => nodes.map(({ type }) => type.name).join();

/** Makes the blocks of an editor from one to the one before another the given ones, changing only what differs, so that the caret keeps its place. */
const replaced = ({ tr, doc }: EditorState, [first, end, nodes]: [number, number, Node[]]): Transaction => {
  const from = doc.children.slice(0, first).reduce((pos, node) => pos + node.nodeSize, 0);
  const was = doc.children.slice(first, end);
  if (typesOf(was) !== typesOf(nodes)) {
    contentReplaced(tr, [from, Fragment.from(was), made(nodes)]);
    return tr;
  }
  let pos = from;
  for (const [at, node] of nodes.entries()) {
    blockReplaced(tr, [pos, first + at, node]);
    pos += node.nodeSize;
  }
  return tr;
};

/** The blocks that a change of the text touched, made anew: where they begin, where those they replace end, and the blocks. */
const touchedBlocks = (text: Y.Text, [events, doc]: [Events, Node]): [number, number, Node[]] => {
  const runs = shownIn(text);
  const [low, high] = touchedIn(events, runs);
  const [first, end] = [runAt(runs, low), runAt(runs, high) + 1];
  return [first, doc.childCount - (runs.length - end), blocksOf(runs.slice(first, end))];
};

/** All the blocks of the text, in place of all those of the editor. */
const allBlocks = (text: Y.Text, doc: Node): [number, number, Node[]] => [0, doc.childCount, blocksOf(shownIn(text))];

/**
 * Shows in the editor what others changed in the text: the blocks it touched, and of them only what differs. What it
 * cannot read stops it until the whole text can be read again.
 */
const shownChange = (view: EditorView, [text, events, isLocal, held]: [Y.Text, Events, boolean, Anchor | null]): Anchor | null => {
  const { doc } = view.state;
  const isStopped = isForeign(view.state);
  const anchor = advanced(isStopped ? held : anchorOf(view.state), events);
  const touched = readOr(() => (isStopped ? allBlocks(text, doc) : touchedBlocks(text, [events, doc])));
  if (touched instanceof Unreadable) {
    view.dispatch(view.state.tr.setMeta(BINDING, true));
    return anchor;
  }
  const edit = replaced(view.state, touched);
  view.dispatch((isLocal ? edit : caretKept(edit, [view.state, anchor])).setMeta(BINDING, false));
  return null;
};

/** Whether a transaction is of the person, and not one that shows what others changed. */
export const isOwn = (transaction: Transaction): boolean => transaction.docChanged && transaction.getMeta(BINDING) === undefined;

/** The text that a person writes into, and the most bytes that one change of it takes. */
export interface Bound {
  text: Y.Text;
  most: number;
}

/** Writes into the text what the person did, step by step. */
const written = ({ text, most }: Bound, transactions: readonly Transaction[]): void => {
  for (const { steps, docs, doc } of transactions.filter(isOwn)) {
    steps.forEach((step, at) => {
      stepWritten(text, [{ was: docs[at] ?? doc, now: docs[at + 1] ?? doc, map: step.getMap() }, { origin: BINDING, most }]);
    });
  }
};

/** Keeps an editor and a Yjs text the same: what the person does goes to the text, and what others do to the editor. */
export const binding = (bound: Bound, foreign: boolean): Plugin<boolean> =>
  new Plugin<boolean>({
    key: BINDING,
    state: {
      init: () => foreign,
      apply: (transaction, known) => {
        const said: unknown = transaction.getMeta(BINDING);
        return typeof said === "boolean" ? said : known;
      },
    },
    filterTransaction: (transaction, state) => !isForeign(state) || !isOwn(transaction),
    appendTransaction: (transactions) => {
      written(bound, transactions);
      return null;
    },
    view: (view) => {
      let held: Anchor | null = null;
      const observe = (events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction): void => {
        if (transaction.origin !== BINDING) held = shownChange(view, [bound.text, events, transaction.local, held]);
      };
      bound.text.observeDeep(observe);
      return {};
    },
  });

/** Whether the text holds something that this editor does not know. */
export const isForeign = (state: EditorState): boolean => BINDING.getState(state) === true;

import { blockOf, copiesWritten, type Move, type Run, runsIn, startOf, stepWritten, Unreadable } from "@agentpages/prose";
import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { ReplaceStep } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import * as Y from "yjs";
import { followed } from "../caret.js";
import { schema } from "../schema/schema.js";

/**
 * The origin of what the editor writes into the text, and the key of what the binding knows: whether the text holds
 * what this editor cannot show, so that it shows no more of it.
 */
export const BINDING: PluginKey<boolean> = new PluginKey<boolean>("binding");

/** The runs of a text, and an empty paragraph for a text that has none. */
const shownIn = (text: Y.Text): Run[] => {
  const runs = runsIn(text);
  return runs.length === 0 ? [{ marker: null, ops: [], start: 0 }] : runs;
};

const docOf = (nodes: readonly Node[]): Node => schema.node("doc", null, nodes);

const blocksOf = (runs: readonly Run[]): Node[] => runs.map((run) => blockOf(run, schema));

/** What a read gives, or null when the text holds what this editor does not know. */
const readOrNull = <T>(read: () => T): T | null => {
  try {
    return read();
  } catch (error) {
    if (error instanceof Unreadable) return null;
    throw error;
  }
};

/** The document of a text, as this editor shows it, or null when it holds what this editor does not know. */
export const documentOf = (text: Y.Text): Node | null => readOrNull(() => docOf(blocksOf(shownIn(text))));

type Events = readonly Y.YEvent<Y.AbstractType<unknown>>[];

/** The places of the text that a change of its letters and markers touched, as they are after it, each from the one before it: what came or went there may have ended that block. */
const changedIn = ({ delta }: Y.YEvent<Y.AbstractType<unknown>>): number[] => {
  const places: number[] = [];
  let at = 0;
  for (const { retain = 0, insert, delete: removed = 0, attributes } of delta) {
    const length = retain + (typeof insert === "string" ? insert.length : Number(insert !== undefined));
    if (attributes !== undefined || insert !== undefined || removed > 0) places.push(Math.max(0, at - 1), at + Math.max(0, length - 1));
    at += length;
  }
  return places;
};

/** The place of a marker whose attributes changed. One that is gone is among the letters and markers that changed. */
const markedIn = ({ target }: Y.YEvent<Y.AbstractType<unknown>>, runs: readonly Run[]): number[] => runs.flatMap(({ marker, start }) => (marker !== null && marker === target ? [start] : []));

/** The first and the last places of the text that a change touched, as they are after it. */
const touchedIn = (events: Events, runs: readonly Run[]): [number, number] => {
  const places = events.flatMap((event) => (event.target instanceof Y.Text ? changedIn(event) : markedIn(event, runs)));
  return [Math.min(...places), Math.max(...places)];
};

/** The run that a place of the text is in. */
const runAt = (runs: readonly Run[], at: number): number => Math.max(0, runs.findLastIndex(({ start }) => start <= at));

/** Replaces what differs between what is at a position of the editor and what a node holds. */
const contentReplaced = (tr: Transaction, [from, was, now]: [number, Fragment, Node]): void => {
  const start = was.findDiffStart(now.content);
  const end = was.findDiffEnd(now.content);
  if (start === null || end === null) return;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  tr.step(new ReplaceStep(from + start, from + end.a + overlap, now.slice(start, end.b + overlap)));
};

/** Makes a block of the editor another of the same type: its attributes, then what differs of its letters. */
const blockReplaced = (tr: Transaction, [pos, now]: [number, Node]): void => {
  const was = tr.doc.resolve(pos).nodeAfter;
  if (was === null || was.type !== now.type) {
    contentReplaced(tr, [pos, Fragment.from(was), docOf([now])]);
    return;
  }
  if (!was.hasMarkup(now.type, now.attrs)) tr.setNodeMarkup(pos, now.type, now.attrs);
  contentReplaced(tr, [pos + 1, was.content, now]);
};

/** Makes the blocks of an editor from one to another the given ones, changing only what differs, so that the caret keeps its place. */
const replaced = ({ tr, doc }: EditorState, [first, last, nodes]: [number, number, Node[]]): Transaction => {
  const from = doc.children.slice(0, first).reduce((pos, node) => pos + node.nodeSize, 0);
  const was = doc.children.slice(first, last + 1);
  if (was.length === nodes.length) nodes.reduce((pos, node) => { blockReplaced(tr, [pos, node]); return pos + node.nodeSize; }, from);
  else contentReplaced(tr, [from, Fragment.from(was), docOf(nodes)]);
  return tr;
};

/** The blocks that a change of the text touched, made anew: where they begin, where those they replace end, and the blocks. */
const touchedBlocks = (text: Y.Text, [events, doc]: [Events, Node]): [number, number, Node[]] => {
  const runs = shownIn(text);
  const [low, high] = touchedIn(events, runs);
  const [first, last] = [runAt(runs, low), runAt(runs, high + 1)];
  return [first, doc.childCount - (runs.length - last), blocksOf(runs.slice(first, last + 1))];
};

/** All the blocks of the text, in place of all those of the editor. */
const allBlocks = (text: Y.Text, doc: Node): [number, number, Node[]] => [0, doc.childCount - 1, blocksOf(shownIn(text))];

/**
 * Shows in the editor what others changed in the text: the blocks it touched, and of them only what differs. What it
 * cannot read stops it until the whole text can be read again.
 */
const shownChange = (view: EditorView, [text, events]: [Y.Text, Events]): void => {
  const { doc } = view.state;
  const touched = readOrNull(() => (isForeign(view.state) ? allBlocks(text, doc) : touchedBlocks(text, [events, doc])));
  const tr = touched === null ? view.state.tr.setMeta(BINDING, true) : followed(replaced(view.state, touched), view.state).setMeta(BINDING, false);
  view.dispatch(tr.setMeta("addToHistory", false));
};

/** Whether a transaction is a change of the person. */
export const isOwn = (transaction: Transaction): boolean => transaction.docChanged && transaction.getMeta(BINDING) === undefined;

/** Blocks in a row, the first of them `from`, that the person moves before another one. */
export interface Moving extends Move {
  from: number;
}

const MOVING = "moving";

/** Marks a transaction as one that only moves blocks, so that their letters are known to be the same. */
export const moving = (transaction: Transaction, move: Moving): Transaction => transaction.setMeta(MOVING, move);

const isMoving = (said: unknown): said is Moving => typeof said === "object" && said !== null;

/** Writes the blocks where they go, and takes them away from where they were. */
const moveWritten = (text: Y.Text, [doc, move]: [Node, Moving]): void => {
  const { from, index, nodes } = move;
  copiesWritten(text, [doc, move]);
  const start = startOf(doc.children.slice(0, from));
  text.delete(start + (index <= from ? startOf(nodes) : 0), startOf(nodes));
};

/** Writes what a transaction of the person did, step by step. */
const transactionWritten = (text: Y.Text, transaction: Transaction): void => {
  const { steps, docs, doc, before } = transaction;
  const move: unknown = transaction.getMeta(MOVING);
  if (isMoving(move)) moveWritten(text, [before, move]);
  else steps.forEach((_, at) => { stepWritten(text, [docs[at] ?? doc, docs[at + 1] ?? doc]); });
};

/** Writes into the text what the person did. */
const written = (text: Y.Text, transactions: readonly Transaction[]): void => {
  const own = transactions.filter(isOwn);
  if (own.length === 0) return;
  text.doc?.transact((transaction) => {
    transaction.meta.set("addToHistory", own.some((one) => one.getMeta("addToHistory") !== false));
    for (const one of own) transactionWritten(text, one);
  }, BINDING);
};

/** Keeps an editor and a Yjs text the same: what the person does goes to the text, and what others do to the editor. */
export const binding = (text: Y.Text): Plugin<boolean> =>
  new Plugin<boolean>({
    key: BINDING,
    state: {
      init: () => false,
      apply: (transaction, foreign) => {
        const said: unknown = transaction.getMeta(BINDING);
        return typeof said === "boolean" ? said : foreign;
      },
    },
    filterTransaction: (transaction, state) => !isForeign(state) || !isOwn(transaction),
    appendTransaction: (transactions) => {
      written(text, transactions);
      return null;
    },
    view: (view) => {
      const observe = (events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction): void => {
        if (transaction.origin !== BINDING) shownChange(view, [text, events]);
      };
      text.observeDeep(observe);
      return { destroy: () => { text.unobserveDeep(observe); } };
    },
  });

/** Whether the text holds something that this editor does not know. */
export const isForeign = (state: EditorState): boolean => BINDING.getState(state) === true;

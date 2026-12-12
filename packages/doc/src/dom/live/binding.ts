import { againOf, blockOf, differenceOf, type Run, runsIn, spansOf, stepsWritten, Unreadable, yjsOf } from "@agentpages/prose";
import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { ReplaceStep } from "prosemirror-transform";
import * as Y from "yjs";
import { followed } from "../caret.js";
import { schema } from "../schema/schema.js";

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
export const documentOf = (text: Y.Text): Node | null => readOrNull(() => made(blocksOf(shownIn(text))));

type Events = readonly Y.YEvent<Y.AbstractType<unknown>>[];

type Change = Y.YEvent<Y.AbstractType<unknown>>["delta"][number];

/** How many places of the text a part of a change is, as it is after it. */
const lengthOf = ({ retain = 0, insert = "" }: Change): number => retain + (typeof insert === "string" ? insert.length : 1);

/** Whether a part of a change may end the block before it, or undo its end: a marker comes, or anything goes. */
const isCut = ({ insert = "", delete: removed }: Change): boolean => typeof insert !== "string" || removed !== undefined;

/** Where what a change of the letters and markers of the text touched begins and ends, as it is after it. */
const changedIn = ({ delta }: Y.YEvent<Y.AbstractType<unknown>>): number[] => {
  const places: number[] = [];
  let at = 0;
  for (const change of delta) {
    const end = at + lengthOf(change);
    if (change.retain === undefined || change.attributes !== undefined) places.push(Math.max(0, at - Number(isCut(change))), end);
    at = end;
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
 * Makes an editor show what changed in the text without it: the blocks it touched, and of them only what differs. What
 * it cannot read stops it until the whole text can be read again.
 */
const shownChange = (state: EditorState, [text, events]: [Y.Text, Events | "all"]): Transaction => {
  const { doc } = state;
  const touched = readOrNull(() => (events === "all" || isForeign(state) ? allBlocks(text, doc) : touchedBlocks(text, [events, doc])));
  return touched === null ? state.tr.setMeta(BINDING, true) : followed(replaced(state, touched), state).setMeta(BINDING, false);
};

/** Whether a transaction is of the person, and not one that shows what changed without it. */
export const isOwn = (transaction: Transaction): boolean => transaction.docChanged && transaction.getMeta(BINDING) === undefined;

/** The text that a person writes into, and the most bytes that one change of it takes. */
export interface Bound {
  text: Y.Text;
  most: number;
}

/** Writes into the text what the person did. Returns whether more went from the text than from the editor. */
const written = ({ text, most }: Bound, transactions: readonly Transaction[]): boolean => {
  const own = transactions.filter(isOwn);
  return own.length > 0 && stepsWritten(text, [own, { origin: BINDING, most }]);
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
    appendTransaction: (...[transactions, , state]) => (written(bound, transactions) ? shownChange(state, [bound.text, "all"]) : null),
    view: (view) => {
      const observe = (events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction): void => {
        if (transaction.origin !== BINDING) view.dispatch(shownChange(view.state, [bound.text, events]));
      };
      const { text } = bound;
      const [spans, again] = [spansOf(yjsOf(text)), againOf(yjsOf(text))];
      const observeMarks = (event: Y.YMapEvent<unknown>, transaction: Y.Transaction): void => {
        if (transaction.origin !== BINDING && (event.target === spans || spans.size > 0)) view.dispatch(shownChange(view.state, [text, "all"]));
      };
      text.observeDeep(observe);
      spans.observe(observeMarks);
      again.observe(observeMarks);
      return {};
    },
  });

/** Whether the text holds something that this editor does not know. */
export const isForeign = (state: EditorState): boolean => BINDING.getState(state) === true;

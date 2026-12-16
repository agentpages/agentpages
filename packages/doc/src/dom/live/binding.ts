import { againOf, blockOf, complete, differenceOf, groupsIn, isTyping, readOr, type Run, spansOf, stepsWritten, tooLargeOf, typeOfGroup, type TooLarge, Unreadable, yjsOf } from "@agentpages/prose";
import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { ReplaceStep, Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { followed } from "../caret.js";
import { schema } from "../schema/schema.js";
import { cellsFollowed } from "../tables/selected.js";
import { advanced, anchorOf, type CaretAnchor, caretKept, type Events } from "./caret-kept.js";

/**
 * The origin of what the editor writes into the text, and the key of what the binding knows: whether the text holds
 * what this editor cannot show, so that it shows no more of it.
 */
export const BINDING: PluginKey<boolean> = new PluginKey<boolean>();

/** What says of a transaction that the editor completes with it what the person did. */
export const COMPLETING: PluginKey<boolean> = new PluginKey<boolean>();

/** The runs of one block of a text: one, or all those of a table. */
type Group = readonly Run[];

/** The blocks of a text, and an empty paragraph for a text that has none. */
const shownIn = (text: Y.Text): Group[] => {
  const groups = groupsIn(text);
  return groups.length === 0 ? [[{ marker: null, ops: [], start: 0 }]] : groups;
};

const made = (nodes: readonly Node[]): Node => schema.node("doc", null, nodes);

const blocksOf = (groups: readonly Group[]): Node[] => groups.map((group) => blockOf(group, schema));

/** The document of a text, as this editor shows it, or why it cannot when the text holds what this editor does not know. */
export const documentOf = (text: Y.Text): Node | Unreadable => readOr(() => made(blocksOf(shownIn(text))));

type Change = Y.YEvent<Y.AbstractType<unknown>>["delta"][number];

/** How many places of the text a part of a change is, as it is after it. */
const lengthOf = ({ retain = 0, insert = "" }: Change): number => retain + (typeof insert === "string" ? insert.length : 1);

/** Whether a part of a change may end the block before it, or undo its end: a marker comes, or anything goes. */
const isCut = ({ insert, delete: removed }: Change): boolean => typeof insert === "object" || removed !== undefined;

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

/** The block that a place of the text is in. */
const blockAt = (groups: readonly Group[], at: number): number => groups.findLastIndex((group) => group.some(({ start }) => start <= at));

/** Replaces what differs between what is at a position of the editor and what a node holds. */
const contentReplaced = (tr: Transaction, [from, was, now]: [number, Fragment, Node]): void => {
  const difference = differenceOf(was, now.content);
  if (difference !== null) tr.step(new ReplaceStep(from + difference.start, from + difference.was, now.slice(difference.start, difference.now)));
};

/** Makes blocks, rows or cells of the editor that follow each other as many others. */
const allReplaced = (tr: Transaction, [from, nodes]: [number, readonly Node[]]): void => {
  nodes.reduce((pos, node) => {
    blockReplaced(tr, [pos, node]);
    return pos + node.nodeSize;
  }, from);
};

/** Makes a block of the editor, or a part of a table, another of the same type: its attributes, then what differs in it. */
const blockReplaced = (tr: Transaction, [pos, now]: [number, Node]): void => {
  const $pos = tr.doc.resolve(pos);
  const was = $pos.parent.child($pos.index());
  if (was.type !== now.type) {
    contentReplaced(tr, [pos, Fragment.from(was), made([now])]);
    return;
  }
  if (!was.hasMarkup(now.type, now.attrs)) tr.setNodeMarkup(pos, now.type, now.attrs);
  if (!now.isTextblock && was.childCount === now.childCount) allReplaced(tr, [pos + 1, now.children]);
  else contentReplaced(tr, [pos + 1, was.content, now]);
};

/** Makes the blocks of an editor from one to the one before another the given ones, changing only what differs, so that the caret keeps its place. */
const replaced = ({ tr, doc }: EditorState, [first, end, nodes]: [number, number, Node[]]): Transaction => {
  const from = doc.children.slice(0, first).reduce((pos, node) => pos + node.nodeSize, 0);
  const was = doc.children.slice(first, end);
  if (was.length === nodes.length) allReplaced(tr, [from, nodes]);
  else contentReplaced(tr, [from, Fragment.from(was), made(nodes)]);
  return tr;
};

/** How many blocks are of the same types at the start of two lists. */
const alikeIn = (was: readonly string[], now: readonly string[]): number => {
  const end = now.findIndex((type, at) => type !== was[at]);
  return end === -1 ? now.length : end;
};

/**
 * The blocks that a change of the text touched, made anew: where they begin, where those they replace end, and the
 * blocks. One marker that comes or goes can make a table of many blocks, or many blocks of a table.
 */
const touchedBlocks = (text: Y.Text, [events, doc]: [Events, Node]): [number, number, Node[]] => {
  const groups = shownIn(text);
  const [low, high] = touchedIn(events, groups.flat());
  const [was, now] = [doc.children.map(({ type }) => type.name), groups.map(typeOfGroup)];
  const first = Math.min(blockAt(groups, low), alikeIn(was, now));
  const end = Math.max(blockAt(groups, high) + 1, now.length - alikeIn(was.toReversed(), now.toReversed()));
  return [first, doc.childCount - (groups.length - end), blocksOf(groups.slice(first, end))];
};

/** All the blocks of the text, in place of all those of the editor. */
const allBlocks = (text: Y.Text, doc: Node): [number, number, Node[]] => [0, doc.childCount, blocksOf(shownIn(text))];

/**
 * Makes an editor show what changed in the text without it: the blocks it touched, and of them only what differs. What
 * it cannot read stops it until the whole text can be read again.
 */
const shownAll = (state: EditorState, text: Y.Text): Transaction => {
  const touched = readOr(() => allBlocks(text, state.doc));
  if (touched instanceof Unreadable) return state.tr.setMeta(BINDING, true);
  return followed(cellsFollowed(replaced(state, touched), state), state).setMeta(BINDING, false);
};

const shownChange = (state: EditorState, [text, events, isLocal, held]: [Y.Text, Events, boolean, CaretAnchor | null]): { tr: Transaction; held: CaretAnchor | null } => {
  const isStopped = isForeign(state);
  const anchor = advanced(isStopped ? held : anchorOf(state), events);
  const touched = readOr(() => (isStopped ? allBlocks(text, state.doc) : touchedBlocks(text, [events, state.doc])));
  if (touched instanceof Unreadable) return { tr: state.tr.setMeta(BINDING, true), held: anchor };
  const edit = replaced(state, touched);
  const kept = isLocal ? edit : caretKept(edit, [state, anchor]);
  return { tr: followed(cellsFollowed(kept, state), state).setMeta(BINDING, false), held: null };
};

/** Whether a transaction is of the person, and not one that shows what changed without it. */
export const isOwn = (transaction: Transaction): boolean => transaction.docChanged && transaction.getMeta(BINDING) === undefined;

/** The text that a person writes into, and the most bytes that one change of it takes. */
export interface Bound {
  text: Y.Text;
  most: number;
  /** Is told when a change is stopped, for a part of it that cannot be parted is larger than that. */
  stopped: (unit: TooLarge) => void;
}

/** Writes into the text what the person did. Returns whether more went from the text than from the editor. */
const written = ({ text, most }: Bound, transactions: readonly Transaction[]): boolean => {
  const own = transactions.filter(isOwn);
  return own.length > 0 && stepsWritten(text, [own, { origin: BINDING, most }]);
};

/** What the editor adds to a change that left a document, under other names: every name is as long. */
const addedTo = (doc: Node): Transform => {
  const edit = new Transform(doc);
  complete(edit, Math.random);
  return edit;
};

/** Whether a change of the person can be written, and says so when it cannot. What the editor adds to one is written with it. */
const isWritable = ({ text, most, stopped }: Bound, transaction: Transaction): boolean => {
  if (transaction.getMeta(COMPLETING) === true || isTyping(transaction)) return true;
  const unit = tooLargeOf(text, [[transaction, addedTo(transaction.doc)], most]);
  if (unit === undefined) return true;
  stopped(unit);
  return false;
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
    filterTransaction: (transaction, state) => !isOwn(transaction) || (!isForeign(state) && isWritable(bound, transaction)),
    appendTransaction: (...[transactions, , state]) => (written(bound, transactions) ? shownAll(state, bound.text) : null),
    view: (view) => {
      let held: CaretAnchor | null = null;
      const observe = (events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction): void => {
        if (transaction.origin === BINDING) return;
        const shown = shownChange(view.state, [bound.text, events, transaction.local, held]);
        held = shown.held;
        view.dispatch(shown.tr);
      };
      const { text } = bound;
      const [spans, again] = [spansOf(yjsOf(text)), againOf(yjsOf(text))];
      const observeMarks = (event: Y.YMapEvent<unknown>, transaction: Y.Transaction): void => {
        if (transaction.origin !== BINDING && (event.target === spans || spans.size > 0)) view.dispatch(shownAll(view.state, text));
      };
      text.observeDeep(observe);
      spans.observe(observeMarks);
      again.observe(observeMarks);
      return {
        destroy: () => {
          text.unobserveDeep(observe);
          spans.unobserve(observeMarks);
          again.unobserve(observeMarks);
        },
      };
    },
  });

/** Whether the text holds something that this editor does not know. */
export const isForeign = (state: EditorState): boolean => BINDING.getState(state) === true;

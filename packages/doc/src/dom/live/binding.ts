import { againOf, blockOf, groupsIn, type Run, spansOf, stepsWritten, typeOfGroup, Unreadable, yjsOf } from "@agentpages/prose";
import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { ReplaceStep } from "prosemirror-transform";
import * as Y from "yjs";
import { followed } from "../caret.js";
import { schema } from "../schema/schema.js";
import { cellsFollowed } from "../tables/selected.js";

/**
 * The origin of what the editor writes into the text, and the key of what the binding knows: whether the text holds
 * what this editor cannot show, so that it shows no more of it.
 */
export const BINDING: PluginKey<boolean> = new PluginKey<boolean>("binding");

/** The runs of one block of a text: one, or all those of a table. */
type Group = readonly Run[];

/** The blocks of a text, and an empty paragraph for a text that has none. */
const shownIn = (text: Y.Text): Group[] => {
  const groups = groupsIn(text);
  return groups.length === 0 ? [[{ marker: null, ops: [], start: 0 }]] : groups;
};

const docOf = (nodes: readonly Node[]): Node => schema.node("doc", null, nodes);

const blocksOf = (groups: readonly Group[]): Node[] => groups.map((group) => blockOf(group, schema));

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

/** The block that a place of the text is in. */
const blockAt = (groups: readonly Group[], at: number): number => Math.max(0, groups.findLastIndex(([run]) => run !== undefined && run.start <= at));

/** Replaces what differs between what is at a position of the editor and what a node holds. */
const contentReplaced = (tr: Transaction, [from, was, now]: [number, Fragment, Node]): void => {
  const start = was.findDiffStart(now.content);
  const end = was.findDiffEnd(now.content);
  if (start === null || end === null) return;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  tr.step(new ReplaceStep(from + start, from + end.a + overlap, now.slice(start, end.b + overlap)));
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
  const was = tr.doc.resolve(pos).nodeAfter;
  if (was === null || was.type !== now.type) {
    contentReplaced(tr, [pos, Fragment.from(was), docOf([now])]);
    return;
  }
  if (!was.hasMarkup(now.type, now.attrs)) tr.setNodeMarkup(pos, now.type, now.attrs);
  if (!now.isTextblock && was.childCount === now.childCount) allReplaced(tr, [pos + 1, now.children]);
  else contentReplaced(tr, [pos + 1, was.content, now]);
};

/** Makes the blocks of an editor from one to another the given ones, changing only what differs, so that the caret keeps its place. */
const replaced = ({ tr, doc }: EditorState, [first, last, nodes]: [number, number, Node[]]): Transaction => {
  const from = doc.children.slice(0, first).reduce((pos, node) => pos + node.nodeSize, 0);
  const was = doc.children.slice(first, last + 1);
  if (was.length === nodes.length) allReplaced(tr, [from, nodes]);
  else contentReplaced(tr, [from, Fragment.from(was), docOf(nodes)]);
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
  const last = Math.max(blockAt(groups, high + 1), now.length - 1 - alikeIn(was.toReversed(), now.toReversed()));
  return [first, doc.childCount - (groups.length - last), blocksOf(groups.slice(first, last + 1))];
};

/** All the blocks of the text, in place of all those of the editor. */
const allBlocks = (text: Y.Text, doc: Node): [number, number, Node[]] => [0, doc.childCount - 1, blocksOf(shownIn(text))];

/**
 * Makes an editor show what changed in the text without it: the blocks it touched, and of them only what differs. What
 * it cannot read stops it until the whole text can be read again.
 */
const shownChange = (state: EditorState, [text, events]: [Y.Text, Events | "all"]): Transaction => {
  const { doc } = state;
  const touched = readOrNull(() => (events === "all" || isForeign(state) ? allBlocks(text, doc) : touchedBlocks(text, [events, doc])));
  const tr = touched === null ? state.tr.setMeta(BINDING, true) : followed(cellsFollowed(replaced(state, touched), state), state).setMeta(BINDING, false);
  return tr.setMeta("addToHistory", false);
};

/** Whether a transaction is a change of the person. */
export const isOwn = (transaction: Transaction): boolean => transaction.docChanged && transaction.getMeta(BINDING) === undefined;

/** Writes into the text what the person did. Returns whether more went from the text than from the editor. */
const written = (text: Y.Text, transactions: readonly Transaction[]): boolean => {
  const own = transactions.filter(isOwn);
  if (own.length === 0) return false;
  return yjsOf(text).transact((transaction) => {
    transaction.meta.set("addToHistory", own.some((one) => one.getMeta("addToHistory") !== false));
    return own.map((one) => stepsWritten(text, one)).some(Boolean);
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
    appendTransaction: (...[transactions, , state]) => (written(text, transactions) ? shownChange(state, [text, "all"]) : null),
    view: (view) => {
      const observe = (events: Y.YEvent<Y.AbstractType<unknown>>[], transaction: Y.Transaction): void => {
        if (transaction.origin !== BINDING) view.dispatch(shownChange(view.state, [text, events]));
      };
      const [spans, again] = [spansOf(yjsOf(text)), againOf(yjsOf(text))];
      const observeMarks = (event: Y.YMapEvent<unknown>, transaction: Y.Transaction): void => {
        if (transaction.origin !== BINDING && (event.target === spans || spans.size > 0)) view.dispatch(shownChange(view.state, [text, "all"]));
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

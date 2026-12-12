import { diffArrays } from "diff";
import { Fragment, type Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { type Block, blocksIn, endOf } from "../../model/places.js";
import type { Splice } from "../change.js";

/** What makes one node another: what comes and goes in it, and the attributes that change. */
interface Difference {
  splices: Splice[];
  attrs: { pos: number; name: string; value: unknown }[];
}

interface Pair {
  was: Block;
  now: Node;
}

/** What a row, a cell or a text in it is the same by. */
const keyOf = ({ attrs }: Node): unknown => attrs.column ?? attrs.id;

const NONE: Difference = { splices: [], attrs: [] };

const joined = (all: readonly Difference[]): Difference => ({ splices: all.flatMap(({ splices }) => splices), attrs: all.flatMap(({ attrs }) => attrs) });

const attrsBetween = ({ was: { node, pos }, now }: Pair): Difference["attrs"] =>
  Object.entries<unknown>(now.attrs).flatMap(([name, value]) => (value === node.attrs[name] ? [] : [{ pos, name, value }]));

const contentBetween = ({ was, now }: Pair): Difference => {
  const [before, after] = [blocksIn(was.node, was.pos + 1), now.children];
  const all: Difference[][] = [];
  let [wasAt, nowAt] = [0, 0];
  for (const { count, added, removed } of diffArrays<unknown>(before.map(({ node }) => keyOf(node)), after.map((node) => keyOf(node) ?? node))) {
    const pos = before[wasAt]?.pos ?? endOf(was) - 1;
    const come = removed ? [] : after.slice(nowAt, nowAt + count);
    const stay = added ? [] : before.slice(wasAt, wasAt + count);
    if (added) all.push([{ ...NONE, splices: [{ from: pos, to: pos, content: Fragment.from(come) }] }]);
    else if (removed) all.push([{ ...NONE, splices: stay.map((block) => ({ from: block.pos, to: endOf(block), content: Fragment.empty })) }]);
    else all.push(stay.flatMap((one, at) => come.slice(at, at + 1).map((node) => between({ was: one, now: node }))));
    wasAt += stay.length;
    nowAt += come.length;
  }
  return joined(all.flat());
};

const wordsBetween = ({ was, now }: Pair): Difference =>
  was.node.content.eq(now.content) ? NONE : { ...NONE, splices: [{ from: was.pos + 1, to: endOf(was) - 1, content: now.content }] };

/** What makes a table, or a part of one, another. Whatever is in both stays as it is. */
export const between = (pair: Pair): Difference => {
  if (pair.was.node.eq(pair.now)) return NONE;
  const { splices, attrs } = pair.now.isTextblock ? wordsBetween(pair) : contentBetween(pair);
  return { splices, attrs: [...attrsBetween(pair), ...attrs] };
};

export const withAttrsSet = (edit: Transform, attrs: Difference["attrs"]): void => {
  for (const { pos, name, value } of attrs) edit.setNodeAttribute(pos, name, value);
};

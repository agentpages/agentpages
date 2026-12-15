import { sizeIn, type Token } from "../tokens.js";

/** Places in a row that go into a text, or out of it, and how far from the first of all they begin. */
export interface WriteUnit {
  from: number;
  tokens: Token[];
  /** Whether a table is only whole with all of it or without it. */
  isWhole: boolean;
}

const typeOf = (token: Token): string | undefined => ("node" in token ? token.node.type.name : undefined);

const rowspanOf = (token: Token): number => (typeOf(token) === "cell" && "node" in token ? Number(token.node.attrs.rowspan) : 1);

type NonEmpty<T> = [T, ...T[]];

/** Places in a row, cut before each that begins a part. */
const cutAt = (tokens: readonly Token[], begins: (token: Token, before: Token) => boolean): NonEmpty<Token>[] => {
  const parts: NonEmpty<Token>[] = [];
  let current: { list: NonEmpty<Token>; last: Token } | undefined;
  for (const token of tokens) {
    if (current === undefined || begins(token, current.last)) {
      current = { list: [token], last: token };
      parts.push(current.list);
    } else {
      current.list.push(token);
      current.last = token;
    }
  }
  return parts;
};

/** The rows among some places, those together that a merged cell holds together. */
export const rowsIn = (tokens: readonly Token[]): Token[][] => {
  const groups: Token[][][] = [];
  let reach = 0;
  for (const [at, row] of cutAt(tokens, (token) => typeOf(token) === "row").entries()) {
    const group = at < reach ? groups.at(-1) : undefined;
    if (group === undefined) groups.push([row]);
    else group.push(row);
    reach = row.reduce((most, token) => Math.max(most, at + rowspanOf(token)), reach);
  }
  return groups.map((parts) => parts.flat());
};

/** Places cut into tables, rows of a table that stays, and what stands between. */
const partsIn = (tokens: readonly Token[]): NonEmpty<Token>[] => cutAt(tokens, (token, before) => typeOf(token) === "table" || typeOf(before) === "end");

/** Units that follow each other. */
const inOrder = (parts: readonly Token[][], start: number): WriteUnit[] => {
  let from = start;
  return parts.map((tokens) => {
    const unit = { from, tokens, isWhole: true };
    from += sizeIn(tokens);
    return unit;
  });
};

/** A table as its first row with the beginning and the end around it, and then each other row before that end. */
const tableUnits = (table: readonly Token[], from: number): WriteUnit[] => {
  const rows = rowsIn(table.slice(1, -1));
  const first = rows.slice(0, 1).flat();
  return [{ from, tokens: [...table.slice(0, 1), ...first, ...table.slice(-1)], isWhole: true }, ...inOrder(rows.slice(1), from + 1 + sizeIn(first))];
};

const unitsOf = (part: NonEmpty<Token>, from: number): WriteUnit[] => {
  if (typeOf(part[0]) === "table" && part.some((token) => typeOf(token) === "end")) return tableUnits(part, from);
  return typeOf(part[0]) === "row" ? inOrder(rowsIn(part), from) : [{ from, tokens: part, isWhole: false }];
};

/**
 * Places in a row as units, in the order that they can go into a text. Once each is there, or once it is gone again when
 * they go out from the last to the first, every table is whole.
 */
export const unitsIn = (tokens: readonly Token[]): WriteUnit[] => {
  let from = 0;
  return partsIn(tokens).flatMap((part) => {
    const units = unitsOf(part, from);
    from += sizeIn(part);
    return units;
  });
};

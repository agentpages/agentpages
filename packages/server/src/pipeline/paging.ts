import { DEFAULT_LIMIT, type Paging } from "@agentpages/protocol";
import type { Key, Reader, Value } from "@agentpages/storage";
import { ok, type Outcome, refuse } from "./outcome.js";

export interface Listing {
  tx: Reader;
  prefix: Key;
  paging: Paging;
  /** What the first page comes after, when it does not begin with the first row. */
  after?: string;
  reverse?: true;
}

export interface ListedRows {
  rows: [Key, Value][];
  /** Present exactly when more rows exist: the key of the last row, without the prefix, and a mark of the list. */
  next: { nextCursor: string } | undefined;
}

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const HEX = 16;

/** A few letters that tell whether a cursor is one of this list: [FNV-1a](https://datatracker.ietf.org/doc/html/rfc9923) of its keys. */
const markOf = (key: Key): string =>
  Array.from(key)
    .reduce((hash, letter) => Math.imul(hash ^ Number(letter.codePointAt(0)), FNV_PRIME) >>> 0, FNV_OFFSET)
    .toString(HEX);

const cursorTo = (prefix: Key, key: Key): string => `${key.slice(prefix.length)}~${markOf(key)}`;

/** The key a cursor of this list stands for. Nothing when no such list gave it. */
const keyOf = (prefix: Key, cursor: string): Key | undefined => {
  const key = `${prefix}${cursor.slice(0, Math.max(0, cursor.lastIndexOf("~")))}`;
  return cursorTo(prefix, key) === cursor ? key : undefined;
};

const STRAY_CURSOR = "cursor: this call returned no such cursor. Send the nextCursor of its last result as it was, with the same other input, or leave cursor out to start at the first.";

/** The first `limit` of rows, and where the rest go on when any are left after them. */
export const pageOf = (prefix: Key, [rows, limit]: [readonly [Key, Value][], number]): ListedRows => {
  const [next] = rows
    .slice(limit)
    .flatMap(() => rows.slice(limit - 1, limit))
    .map(([key]) => ({ nextCursor: cursorTo(prefix, key) }));
  return { rows: rows.slice(0, limit), next };
};

/** One page of the rows under `prefix`. It reads one row more than it returns, to know whether more exist. */
export const list = async ({ tx, prefix, paging, after: start = "", ...direction }: Listing): Promise<Outcome<ListedRows>> => {
  const { cursor, limit = DEFAULT_LIMIT } = paging;
  const after = cursor === undefined ? `${prefix}${start}` : keyOf(prefix, cursor);
  if (after === undefined) return refuse({ error: "InvalidParams", message: STRAY_CURSOR });
  const rows = await tx.scan({ prefix, limit: limit + 1, ...(after !== prefix && { after }), ...direction });
  return ok(pageOf(prefix, [rows, limit]));
};

import type * as Y from "yjs";

/** A change of what a Yjs document holds, and at most how many bytes it takes. */
export interface YjsWrite {
  bytes: number;
  act: () => void;
}

/** A change of a text that leaves a document. */
export interface TextWrite extends YjsWrite {
  /** What it takes out: from which place on, and how many places. */
  takes?: [at: number, length: number];
}

/** What Yjs writes of a change beside what it holds: ids and lengths. */
export const BARE = 100;

/** What a text, or the JSON of a value, takes in bytes at most. */
export const bytesOf = (value: unknown): number => 3 * JSON.stringify(value).length;

export const deleted = (text: Y.Text, [at, length]: [number, number]): TextWrite[] =>
  length === 0 ? [] : [{ bytes: BARE, takes: [at, length], act: () => { text.delete(at, length); } }];

/** An entry of a map that is written, whatever the map had there. */
export const entryWritten = (map: Y.Map<unknown>, [key, value]: [string, unknown]): YjsWrite => ({ bytes: BARE + bytesOf(value), act: () => { map.set(key, value); } });

/** How changes are to be made: as transactions of an origin, none of them above so many bytes where that can be. */
export interface Writing {
  origin?: unknown;
  most: number;
}

/** All in one transaction: the one that is under way, if there is one. */
export const AT_ONCE: Writing = { most: Infinity };

/** Makes changes in order, as many at once as fit. Each is asked for once those before it are made. */
export const allWritten = (yjs: Y.Doc, [writes, { origin, most }]: [Iterable<YjsWrite>, Writing]): void => {
  const all = writes[Symbol.iterator]();
  let next = all.next();
  const group = (): void => {
    for (let left = most; next.done !== true && (left === most || next.value.bytes <= left); next = all.next()) {
      left -= next.value.bytes;
      next.value.act();
    }
  };
  while (next.done !== true) yjs.transact(group, origin);
};

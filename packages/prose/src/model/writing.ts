import type * as Y from "yjs";

/** A change of what a Yjs document holds, and at most how many bytes it takes. */
export interface YjsWrite {
  bytes: number;
  act: () => void;
  /** What it is a part of that is never there in part, if it is. */
  whole?: Whole;
  /** At most how many bytes the largest part of it takes that no change can cut, such as the marker of a picture. */
  uncut?: number;
}

/** Changes in a row that are made at once, whatever they take together. */
interface Whole {
  bytes: number;
}

/** A change of a text that leaves a document. */
export interface TextWrite extends YjsWrite {
  /** What it takes out: from which place on, and how many places. */
  takes?: [at: number, length: number];
}

/** What Yjs writes of a change beside what it holds: ids and lengths. */
export const BARE = 100;

/** What a text, or the JSON of a value, takes in bytes at most. */
export const bytesOf = (value: unknown): number => {
  const json = JSON.stringify(value);
  return json.length + 2 * (json.match(/[^ -~]/gu) ?? []).length;
};

export const deleted = (text: Y.Text, [at, length]: [number, number]): TextWrite[] =>
  length === 0 ? [] : [{ bytes: BARE, takes: [at, length], act: () => { text.delete(at, length); } }];

/** An entry of a map that is written, whatever the map had there. */
export const entryWritten = (map: Y.Map<unknown>, [key, value]: [string, unknown]): YjsWrite => ({ bytes: BARE + bytesOf(value), act: () => { map.set(key, value); } });

/** How changes are to be made: as transactions of an origin, none of them above so many bytes where that can be. */
export interface Writing {
  origin?: unknown;
  most: number;
}

export const bytesIn = (writes: readonly YjsWrite[]): number => writes.reduce((sum, { bytes }) => sum + bytes, 0);

/** Makes changes one whole. */
export const asWhole = <T extends YjsWrite>(writes: readonly T[]): T[] => {
  const whole = { bytes: bytesIn(writes) };
  return writes.map((write) => Object.assign(write, { whole }));
};

/** What is noted of a text between its changes. It changes nothing. */
export const noting = (act: () => void): TextWrite => ({ bytes: 0, act });

/** Whether changes can be made with none above so many bytes. It makes none of them. */
export const areWithin = (writes: Iterable<YjsWrite>, most: number): boolean => {
  for (const { whole, uncut = 0 } of writes) if (Math.max(whole?.bytes ?? 0, uncut) > most) return false;
  return true;
};

/** All in one transaction: the one that is under way, if there is one. */
export const AT_ONCE: Writing = { most: Infinity };

/** Whether a change goes with the one before it, when so many bytes are left. */
const goesWith = (last: YjsWrite, [{ bytes, whole }, left]: [YjsWrite, number]): boolean => (whole !== undefined && whole === last.whole) || (whole?.bytes ?? bytes) <= left;

/** Makes changes in order, as many at once as fit. Each is asked for once those before it are made. */
export const allWritten = (yjs: Y.Doc, [writes, { origin, most }]: [Iterable<YjsWrite>, Writing]): void => {
  const all = writes[Symbol.iterator]();
  let next = all.next();
  const group = (): void => {
    let [left, last]: [number, YjsWrite | undefined] = [most, undefined];
    while (next.done !== true && (last === undefined || goesWith(last, [next.value, left]))) {
      last = next.value;
      left -= last.bytes;
      last.act();
      next = all.next();
    }
  };
  while (next.done !== true) yjs.transact(group, origin);
};

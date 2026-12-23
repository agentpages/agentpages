import type * as Y from "yjs";
import type { Cover } from "./schema.js";

/** A change of what a Yjs document holds, and at most how many bytes it takes. */
export interface YjsWrite {
  bytes: number;
  act: () => void;
  /** What it is a part of that is never there in part, if it is. */
  whole?: Uncut;
  /** The block that it is a part of, which is there in part only when it is too large for one change. */
  block?: Whole;
  /** At most how many bytes the largest part of it takes that no change can cut, such as the marker of a picture. */
  uncut?: number;
}

/** Changes in a row, and what they take together. */
interface Whole {
  bytes: number;
}

/** What is written at once or not at all. */
export type TooLarge = "block" | "row";

interface Uncut extends Whole {
  unit: TooLarge;
}

/** Letters and markers that a change put in, and the spans they have. */
export interface Put {
  ids: readonly Y.ID[];
  covers: readonly Cover[];
}

/** A change of a text. It answers what it put in. */
export interface TextWrite extends YjsWrite {
  act: () => readonly Put[];
  /** What it takes out: from which place on, and how many places. */
  takes?: [at: number, length: number];
}

const NOTHING_PUT: readonly Put[] = [];

/** What makes a change that puts nothing in. */
export const puttingNothing = (act: () => void) => (): readonly Put[] => {
  act();
  return NOTHING_PUT;
};

/** A change of what a Yjs document holds as a change of a text that puts nothing in. */
export const asTextWrite = (write: YjsWrite): TextWrite => ({ ...write, act: puttingNothing(write.act) });

/** What Yjs writes of a change beside what it holds: ids and lengths. */
export const BARE = 100;

/** What an entry that says what is written again takes in bytes at most. */
export const ENTRY: number = 2 * BARE;

/** What a text, or the JSON of a value, takes in bytes at most. */
export const bytesOf = (value: unknown): number => {
  const json = JSON.stringify(value);
  return json.length + 2 * (json.match(/[^ -~]/gu) ?? []).length;
};

export const deleted = (text: Y.Text, [at, length]: [number, number]): TextWrite[] =>
  length === 0 ? [] : [{ bytes: BARE, takes: [at, length], act: puttingNothing(() => { text.delete(at, length); }) }];

/** An entry of a map that is written, whatever the map had there. */
export const entryWritten = (map: Y.Map<unknown>, [key, value]: [string, unknown]): YjsWrite => ({ bytes: BARE + bytesOf(value), act: () => { map.set(key, value); } });

/** How changes are to be made: as transactions of an origin, none of them above so many bytes where that can be. */
export interface Writing {
  origin?: unknown;
  most: number;
  /** What ends each transaction, whatever it made. */
  closing?: () => void;
}

export const bytesIn = (writes: readonly Pick<YjsWrite, "bytes">[]): number => writes.reduce((sum, { bytes }) => sum + bytes, 0);

const asUncut = <T extends YjsWrite>(writes: readonly T[], unit: TooLarge): T[] => {
  const whole = { bytes: bytesIn(writes), unit };
  return writes.map((write) => Object.assign(write, { whole, block: undefined }));
};

/** Makes changes one whole, of rows that go together. */
export const asWhole = <T extends YjsWrite>(writes: readonly T[]): T[] => asUncut(writes, "row");

/** Makes changes one whole, of a block that moves. */
export const asMoved = <T extends YjsWrite>(writes: readonly T[]): T[] => asUncut(writes, "block");

/** Makes changes those of one block. */
export const asBlock = <T extends YjsWrite>(writes: readonly T[]): T[] => {
  const block = { bytes: bytesIn(writes) };
  return writes.map((write) => Object.assign(write, { block }));
};

/** What is noted of a text between its changes. It changes nothing. */
export const noting = (act: () => void): TextWrite => ({ bytes: 0, act: puttingNothing(act) });

const unitAbove = ({ whole, uncut = 0 }: YjsWrite, most: number): TooLarge | undefined => {
  if (whole !== undefined && whole.bytes > most) return whole.unit;
  return uncut > most ? "block" : undefined;
};

/** What is too large among changes of which none is to be above so many bytes, if anything is. It makes none of them. */
export const tooLargeIn = (writes: readonly YjsWrite[], most: number): TooLarge | undefined => writes.map((write) => unitAbove(write, most)).find((unit) => unit !== undefined);

/** All in one transaction: the one that is under way, if there is one. */
export const AT_ONCE: Writing = { most: Infinity };

/** Whether a change goes with the one before it, when so many bytes are left. */
const goesWith = (last: YjsWrite, [{ bytes, whole, block }, left]: [YjsWrite, number]): boolean => {
  if (whole !== undefined) return whole === last.whole || whole.bytes <= left;
  return (block === last.block ? bytes : (block?.bytes ?? bytes)) <= left;
};

/** The transactions that make a part of a change after the first. */
const laterParts = new WeakSet<Y.Transaction>();

/** Whether a transaction makes a part of a change after the first, which is undone with the parts before it. */
export const isLaterPart = (transaction: Y.Transaction): boolean => laterParts.has(transaction);

/** Makes changes in order, as many at once as fit. Each is asked for once those before it are made. */
export const allWritten = (yjs: Y.Doc, [writes, { origin, most, closing }]: [Iterable<YjsWrite>, Writing]): void => {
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
    closing?.();
  };
  let parts = 0;
  const part = (transaction: Y.Transaction): void => {
    if (parts > 0) laterParts.add(transaction);
    parts += 1;
    group();
  };
  while (next.done !== true) yjs.transact(part, origin);
};

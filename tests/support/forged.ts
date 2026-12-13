import type * as Y from "yjs";

/** A number as Yjs writes it. */
export const varUint = (number: number): number[] => (number < 0x80 ? [number] : [0x80 | number % 0x80, ...varUint(Math.floor(number / 0x80))]);

/** Letters as Yjs writes them. */
export const varString = (text: string): number[] => [...varUint(text.length), ...new TextEncoder().encode(text)];

export const idBytes = ({ client, clock }: Y.ID): number[] => [...varUint(client), ...varUint(clock)];

/** An update of one struct, as Yjs writes it, with the deletes after it. */
export const structUpdate = ({ client, clock, struct, deletes = [0] }: { client: number; clock: number; struct: number[]; deletes?: number[] }): Uint8Array =>
  Uint8Array.from([1, 1, ...varUint(client), ...varUint(clock), ...struct, ...deletes]);

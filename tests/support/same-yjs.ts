import { createHash, webcrypto } from "node:crypto";
import { type Random, seeded } from "./random.ts";

/** What Yjs draws its client ids from, and the time by which its undo joins changes. Import this before Yjs, which takes both when it loads. */
const source: { random: Random; now: number } = { random: seeded(1), now: 1_000_000 };

Object.assign(webcrypto, { getRandomValues: (values: Uint32Array): Uint32Array => values.fill(Math.floor(source.random() * 2 ** 32)) });

/** Digests that are asked for together are done in that order, and not as threads get to them. */
Object.assign(webcrypto.subtle, {
  digest: (_algorithm: string, bytes: Uint8Array): Promise<ArrayBuffer> => Promise.resolve(Uint8Array.from(createHash("sha256").update(bytes).digest()).buffer),
});

Date.now = () => source.now;

/** Makes everything that Yjs draws and the time it reads the same in every run. */
export const sameYjs = (seed: number): void => {
  source.random = seeded(seed);
  source.now = 1_000_000;
};

/** Lets time pass for Yjs. */
export const passForYjs = (ms: number): void => {
  source.now += ms;
};

import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import type { Random } from "../model/ids.js";

const WORDS = 2 ** 32;

/** Where the Yjs clients of Stores begin. Yjs gives an editor a client below 2^32. */
export const STORES: number = WORDS;

const digestOf = (text: string): Uint8Array => sha256(utf8ToBytes(text));

/** The number below 2^32 that a digest starts with. */
const numberOf = (digest: Uint8Array): number => digest.slice(0, 4).reduce((number, byte) => number * 256 + byte, 0);

/** The Yjs client id of the Store in a session. It is beyond 2^32, where no editor chooses its own. */
export const clientOf = (session: string): number => STORES + numberOf(digestOf(session));

/** Numbers that are the same for the same seed: each is of the digest of the one before. */
export const randomFrom = (seed: string): Random => {
  let digest = digestOf(seed);
  return () => {
    digest = sha256(digest);
    return numberOf(digest) / WORDS;
  };
};

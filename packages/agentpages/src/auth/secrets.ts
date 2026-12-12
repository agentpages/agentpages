import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Who the one user of the server is, and the secrets only they and the server know. */
export interface Secrets {
  /** What the Store knows the user by. */
  subject: string;
  /** The name other viewers see. */
  name: string;
  /** What an agent and a sign-in present: at least 32 characters that nobody can guess. */
  token: string;
  /** What every other secret is made from: at least 32 characters that nobody can guess. */
  key: string;
}

const MIN_LENGTH = 32;

const strong = (secret: string): string => {
  if (secret.length < MIN_LENGTH) throw new RangeError("token and key must be at least 32 characters.");
  return secret;
};

export const checked = ({ token, key, ...named }: Secrets): Secrets => ({ ...named, token: strong(token), key: strong(key) });

export type Purpose = "actor" | "ticket" | "pass" | `session ${string}`;

/** The 32 bytes that serve one purpose. Those of one purpose say nothing of the key or of another purpose. */
export const derived = (key: string, purpose: Purpose): Buffer => createHmac("sha256", key).update(purpose).digest();

const digest = (text: string): Buffer => createHash("sha256").update(text).digest();

/** Whether `presented` is `secret`. How long it takes says nothing of the secret. */
export const same = (presented: string, secret: string): boolean => timingSafeEqual(digest(presented), digest(secret));

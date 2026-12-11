import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import * as v from "valibot";
import { derived, type Purpose } from "./secrets.js";

export interface Seals<T> {
  /** `value`, which nobody else can read or make, for one page. */
  seal(pageId: string, value: T): string;
  /** The value. Nothing when it was changed, was sealed for another purpose or page, or with another key. */
  unseal(pageId: string, sealed: string): T | null;
}

export interface Sealing<T> {
  secret: string;
  purpose: Purpose;
  schema: v.GenericSchema<unknown, T>;
}

const CIPHER = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEAD_BYTES = IV_BYTES + TAG_BYTES;

/** Seals the values of one purpose. */
export const sealsOf = <T>({ secret, purpose, schema }: Sealing<T>): Seals<T> => {
  const key = derived(secret, purpose);
  return {
    seal: (pageId, value) => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(CIPHER, key, iv).setAAD(Buffer.from(pageId));
      const body = [cipher.update(JSON.stringify(value)), cipher.final()];
      return Buffer.concat([iv, cipher.getAuthTag(), ...body]).toString("base64url");
    },
    unseal: (pageId, sealed) => {
      const bytes = Buffer.from(sealed, "base64url");
      try {
        const opener = createDecipheriv(CIPHER, key, bytes.subarray(0, IV_BYTES));
        opener.setAAD(Buffer.from(pageId)).setAuthTag(bytes.subarray(IV_BYTES, HEAD_BYTES));
        const text = Buffer.concat([opener.update(bytes.subarray(HEAD_BYTES)), opener.final()]).toString();
        return v.parse(schema, JSON.parse(text));
      } catch {
        return null;
      }
    },
  };
};

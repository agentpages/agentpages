import type { Visitor } from "@agentpages/server";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import * as v from "valibot";
import { derived } from "../auth/secrets.js";

/** What lets the frame of a page load: the link and the viewer it loads for. */
interface Ticket {
  url: string;
  visitor: Visitor;
  /** The version the frame shows. */
  version: number;
  /** When it ends, in milliseconds since the Unix epoch. */
  exp: number;
  /** The frame origin of the view whose frame this page is in, which may frame it too. */
  within?: string;
}

export interface Tickets {
  /** A ticket for the frame of a page, which nobody else can read or make. */
  seal(pageId: string, ticket: Ticket): string;
  /** The ticket. Nothing when it was changed, was made with another key or is for another page. */
  unseal(pageId: string, sealed: string): Ticket | null;
}

const TicketSchema: v.GenericSchema<unknown, Ticket> = v.object({
  url: v.string(),
  visitor: v.variant("kind", [
    v.object({ kind: v.literal("viewer"), subject: v.string(), name: v.exactOptional(v.string()) }),
    v.object({ kind: v.literal("anonymous") }),
  ]),
  version: v.number(),
  exp: v.number(),
  within: v.exactOptional(v.string()),
});

const CIPHER = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEAD_BYTES = IV_BYTES + TAG_BYTES;

export const ticketsUnder = (secret: string): Tickets => {
  const key = derived(secret, "ticket");
  return {
    seal: (pageId, ticket) => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(CIPHER, key, iv).setAAD(Buffer.from(pageId));
      const body = [cipher.update(JSON.stringify(ticket)), cipher.final()];
      return Buffer.concat([iv, cipher.getAuthTag(), ...body]).toString("base64url");
    },
    unseal: (pageId, sealed) => {
      const bytes = Buffer.from(sealed, "base64url");
      try {
        const opener = createDecipheriv(CIPHER, key, bytes.subarray(0, IV_BYTES));
        opener.setAAD(Buffer.from(pageId)).setAuthTag(bytes.subarray(IV_BYTES, HEAD_BYTES));
        const text = Buffer.concat([opener.update(bytes.subarray(HEAD_BYTES)), opener.final()]).toString();
        return v.parse(TicketSchema, JSON.parse(text));
      } catch {
        return null;
      }
    },
  };
};

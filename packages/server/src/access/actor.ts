import type { Actor, LiveAuthor, Viewer } from "@agentpages/protocol";
import { base64url, type Bytes, bytesOf, joined, sha256 } from "../pipeline/digest.js";
import type { Principal } from "./principal.js";

const MIN_KEY_BYTES = 32;
const BLOCK_BYTES = 64;
const INNER_PAD = 0x36;
const OUTER_PAD = 0x5c;

/**
 * HMAC-SHA-256, as https://www.rfc-editor.org/rfc/rfc2104 defines it. It needs nothing of the platform but its
 * SHA-256.
 */
const hmac = async (key: Bytes, message: Bytes): Promise<Bytes> => {
  const block = key.length > BLOCK_BYTES ? await sha256(key) : key;
  const padded = (pad: number): Bytes => Uint8Array.from({ length: BLOCK_BYTES }, (_, at) => (block[at] ?? 0) ^ pad);
  return sha256(joined(padded(OUTER_PAD), await sha256(joined(padded(INNER_PAD), message))));
};

/** Who makes a request, and the page the request names when it names one. */
interface Seen {
  principal: Principal;
  pageId: string | undefined;
}

/**
 * How a Store names who makes a request. The id of a viewer is the HMAC of the page and the subject under the key of
 * the Store: the same on one page, another on every other page, and not the subject.
 */
export interface Actors {
  /** Who a commit or a log record names. */
  actorOf(seen: Seen): Promise<Actor>;
  /**
   * A viewer as `identity/get` and the entries of a thread show them: under the id of their `Actor`, with their name
   * if they have one. Anyone else is nobody.
   */
  viewerOf(seen: Seen): Promise<Viewer | null>;
  /** In whose name they write into a live document: a viewer's, as `viewerOf` shows them, or that of what they are. */
  authorOf(seen: Seen): Promise<LiveAuthor>;
  /** The id of the viewer that a subject is on a page. */
  viewerIdOf(viewer: { subject: string; pageId: string }): Promise<string>;
  /** How the other views of a page know one that is present: the HMAC of the page and of the `viewId` that only its host knows. */
  keyOf(view: { pageId: string; viewId: string }): Promise<string>;
}

const named = ({ name }: { name?: string }): { name?: string } => (name === undefined ? {} : { name });

/** The actors of a Store with this `actorKey`. It throws when the key is shorter than 32 bytes. */
export const actorsUnder = (actorKey: string): Actors => {
  const key = bytesOf(actorKey);
  if (key.length < MIN_KEY_BYTES) throw new RangeError("actorKey must be at least 32 bytes.");
  const signed = async (text: string): Promise<string> => base64url(await hmac(key, bytesOf(text)));
  const idOf = (subject: string, pageId = ""): Promise<string> => signed(`${pageId}/${subject}`);
  const viewerOf: Actors["viewerOf"] = async ({ principal, pageId }) =>
    principal.kind === "viewer" ? { id: await idOf(principal.subject, pageId), ...named(principal) } : null;
  const actorOf: Actors["actorOf"] = async ({ principal, pageId }) =>
    principal.kind === "viewer" ? { kind: "viewer", id: await idOf(principal.subject, pageId) } : { kind: principal.kind === "agent" ? "agent" : "anonymous" };
  return {
    actorOf,
    viewerOf,
    authorOf: async (seen) => (await viewerOf(seen)) ?? { id: (await actorOf(seen)).kind },
    viewerIdOf: ({ subject, pageId }) => idOf(subject, pageId),
    keyOf: ({ pageId, viewId }) => signed(`view/${pageId}/${viewId}`),
  };
};

import { LETTERS } from "@agentpages/conformance";
import { fromBase64, toBase64 } from "@agentpages/protocol";
import { op, PAGE } from "./store.ts";
import { pageOfType } from "./typed-page.ts";

/** The requests that make `PAGE` a page of a type whose texts are live and whose tasks are not. */
export const LIVE_PAGE: [string, unknown][] = pageOfType({ texts: { live: LETTERS }, tasks: { schema: {} } });

/** Lines of letters, as the bytes of an update or of a state. */
export const bytesOf = (...lines: string[]): Uint8Array => new TextEncoder().encode(lines.join("\n"));

export const base64Of = (...lines: string[]): string => toBase64(bytesOf(...lines));

/** The lines that bytes hold. */
export const linesIn = (bytes: Uint8Array): string[] => new TextDecoder().decode(bytes).split("\n");

export const linesOf = (base64 = ""): string[] => linesIn(fromBase64(base64));

/** A merge of lines into the text `a`. */
export const merge = (...lines: string[]): Record<string, unknown> => ({ op: "merge", collection: "texts", id: "a", update: base64Of(...lines) });

/** A delete of the text `a`. */
export const REMOVE: Record<string, unknown> = { op: "delete", collection: "texts", id: "a" };

/** An agent's edit of the text `a` of `PAGE`. */
export const editing = (opNumber: number, edit: unknown): Record<string, unknown> => ({ opId: op(opNumber), pageId: PAGE, collection: "texts", id: "a", edit });

/** An agent's read of the text `a` of `PAGE`. */
export const reading = (fields: object = {}): Record<string, unknown> => ({ pageId: PAGE, collection: "texts", id: "a", view: "text", ...fields });

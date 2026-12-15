import { ID } from "../model/ids.js";

/** What starts the name of a footnote that is not the id of a block yet. */
export const NEW_NOTE = "^";

const UNICODE = /./u.flags;

const NAMED = new RegExp(`^(?:${ID}$|\\^)`, UNICODE);

/** A footnote named by the id of its block. */
export const NOTES: RegExp = new RegExp(String.raw`\[\^(${ID})\]`, UNICODE);

/** What the block of a footnote is called: its id, or a name that gives way to one. */
export const noteFrom = ({ identifier }: { identifier: string }): string => (NAMED.test(identifier) ? identifier : NEW_NOTE + identifier);

import type { LiveBrought, LiveRefusal } from "@agentpages/protocol";
import type * as Y from "yjs";
import { type Astray, astrayIn, type Attributed, namedIn } from "./authors.js";
import { type Contest, contestIn, contestSettled } from "./contested.js";
import { textOf } from "./fold.js";
import { isOutlivedBy, outlivedTaken } from "./outlived.js";
import type { Unproven } from "./reproposed.js";
import { astrayTaken, unprovenTaken } from "./taken.js";
import type { MergeEffect } from "./touched.js";
import { readOf } from "./unread.js";

/** What a merge claims of suggestions that does not hold. */
export interface FalseClaims {
  /** What it decided after someone else decided the opposite. */
  contest: Contest;
  /** What it says in the name of an author who said it of other letters. */
  astray: readonly Astray[];
  /** What it says are copies of letters that others suggest, which cannot be told any more. */
  unproven: readonly Unproven[];
  /** Whether something stands that a decision took away. */
  isOutlived: boolean;
}

/** What a merge did, and what is to be looked at of it. */
interface Claimed {
  touched: MergeEffect;
  named: readonly Attributed[];
  unproven: readonly Unproven[];
}

/** What an update that is not merged yet proposes in the name of someone else, or why it cannot be read. */
export const namedBy = (yjs: Y.Doc, brought: LiveBrought): ReturnType<typeof readOf<Attributed[]>> => readOf(() => namedIn(yjs, brought));

/** What a merge claims that does not hold, of what it proposes in the name of someone else, of what it decides and of what it copies. */
export const claimsIn = (text: Y.Text, { touched, named, unproven }: Claimed): FalseClaims => ({
  contest: contestIn(text, touched),
  astray: astrayIn(text, named),
  unproven,
  isOutlived: isOutlivedBy(text, touched.brought),
});

/** Why an update is refused that proposes something as someone else, where no honest editor would. */
export const forgedIn = ({ astray }: FalseClaims): LiveRefusal | undefined =>
  astray
    .filter(({ isRestated }) => !isRestated)
    .map(({ span: { kind, fields } }): LiveRefusal => ({ error: "InvalidParams", code: "not_author", message: `The update adds \`${kind}\` to suggestion ${String(fields.s)} in the name of someone else.` }))[0];

export const areClaims = ({ contest, astray, unproven, isOutlived }: FalseClaims): boolean => isOutlived || contest.opposed.length + astray.length + unproven.length > 0;

/** Takes back what does not hold, and says what of it the person should know. */
export const claimsSettled = (yjs: Y.Doc, { contest, astray, unproven, isOutlived }: FalseClaims): string[] => {
  const told = contestSettled(textOf(yjs), contest);
  astrayTaken(yjs, astray);
  if (isOutlived) outlivedTaken(textOf(yjs));
  unprovenTaken(textOf(yjs), unproven);
  return told;
};

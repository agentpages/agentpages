import { type Issue, problemOf } from "@agentpages/protocol";
import type { ProseRefusal } from "../model/refusal.js";
import type { OpChange } from "./change.js";

/** What ops do to a document, or why they cannot be done. */
export type Changes = OpChange[] | { refusal: ProseRefusal };

const NONE: readonly never[] = [];

/** A decision changes the document once every other op has. */
export const DECIDED: OpChange = { reach: NONE, splices: NONE, notices: NONE };

type Made = OpChange | { refusal: ProseRefusal };

const isRefused = (made: Made): made is { refusal: ProseRefusal } => "refusal" in made;

type OpRefusal = ProseRefusal & { opIndex: number };

const issueOf = ({ opIndex, message }: OpRefusal): Issue => ({ path: ["ops", opIndex], message });

/** What is wrong with every op that cannot be made, as one refusal with the code of the first. */
const refusalOf = (refused: readonly [OpRefusal, ...OpRefusal[]]): ProseRefusal => {
  const [first, ...rest] = refused;
  const current = [...new Set(refused.flatMap((one) => (one.current === undefined ? [] : [one.current])))].join("\n\n");
  return { ...first, message: problemOf([issueOf(first), ...rest.map(issueOf)]).message, ...(current !== "" && { current }) };
};

/** What every op does, or why those that cannot be done cannot. */
export const allMade = (made: readonly Made[]): Changes => {
  const [changes, refused]: [OpChange[], OpRefusal[]] = [[], []];
  for (const [opIndex, one] of made.entries()) {
    if (isRefused(one)) refused.push({ ...one.refusal, opIndex });
    else changes.push(one);
  }
  const [first, ...rest] = refused;
  return first === undefined ? changes : { refusal: refusalOf([first, ...rest]) };
};

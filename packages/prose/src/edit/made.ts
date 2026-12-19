import { type Issue, problemOf } from "@agentpages/protocol";
import type { ProseRefusal } from "../model/refusal.js";
import type { OpChange } from "./change.js";

/** What ops do to a document, or why they cannot be done. */
export type Changes = OpChange[] | { refusal: ProseRefusal };

/** A decision changes the document once every other op has. */
export const DECIDED: OpChange = { reach: [], splices: [], notices: [] };

type Made = OpChange | { refusal: ProseRefusal };

const isRefused = (made: Made): made is { refusal: ProseRefusal } => "refusal" in made;

/** What is wrong with every op that cannot be made, as one refusal with the code of the first. */
const refusalOf = (refused: readonly (ProseRefusal & { opIndex: number })[]): ProseRefusal | undefined => {
  const [first, ...rest] = refused.map(({ opIndex, message }): Issue => ({ path: ["ops", opIndex], message }));
  const current = [...new Set(refused.flatMap((one) => (one.current === undefined ? [] : [one.current])))].join("\n\n");
  return refused[0] && first && { ...refused[0], message: problemOf([first, ...rest]).message, ...(current !== "" && { current }) };
};

/** What every op does, or why those that cannot be done cannot. */
export const allMade = (made: readonly Made[]): Changes => {
  const [changes, refused]: [OpChange[], (ProseRefusal & { opIndex: number })[]] = [[], []];
  for (const [opIndex, one] of made.entries()) {
    if (isRefused(one)) refused.push({ ...one.refusal, opIndex });
    else changes.push(one);
  }
  const refusal = refusalOf(refused);
  return refusal === undefined ? changes : { refusal };
};

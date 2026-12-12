import type { Issue, Issues } from "../common/validate.js";
import { pathText } from "../input/words.js";
import { ERRORS } from "./table.js";
import type { Failure, FailureInput, Problem } from "./types.js";

/** So many that a call is put right at once, and so few that a message stays one. */
const MOST_ISSUES = 20;

/** Builds a failure whose `retryable` is the spec's value for that error. */
export const failure = (input: FailureInput): Failure => ({ ...input, retryable: ERRORS[input.error].retryable });

const opIndexOf = ([, position]: readonly PropertyKey[] = []): { opIndex?: number } => (typeof position === "number" ? { opIndex: position } : {});

const isAboutOp = ({ path = [] }: Issue): boolean => path[0] === "ops" && typeof path[1] === "number";

const line = ({ message, path = [] }: Issue): string => `${pathText(path) || "The input"}: ${message}`;

const more = (count: number): string[] => (count > 0 ? [`and ${count} more`] : []);

const sentence = ([first, ...rest]: Issues): string =>
  rest.length === 0 ? line(first) : [`Nothing was done. Put these ${rest.length + 1} right and call again:`, ...[first, ...rest].slice(0, MOST_ISSUES).map(line), ...more(rest.length + 1 - MOST_ISSUES)].join("\n- ");

/** What is wrong with a request as one problem, whose message names every field that is wrong and whose `opIndex` is the first op that is. */
export const problemOf = (issues: Issues): Problem => ({
  error: "InvalidParams",
  message: sentence(issues),
  ...opIndexOf(issues.find(isAboutOp)?.path),
});

/** Turns the issues of a failed validation into `InvalidParams`, naming every field that is wrong and the first op that is. */
export const invalidParams = ({ requestId, issues }: { requestId: string; issues: Issues }): Failure => failure({ ...problemOf(issues), requestId });

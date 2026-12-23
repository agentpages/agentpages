import type { ErrorName } from "@agentpages/protocol";

/** What was wrong with an edit or a read. */
export type RefusalCode = "guard_mismatch" | "find_none" | "block_gone" | "guard_missing" | "find_repeats" | "not_inline" | "blocks_apart" | "overlap" | "wrong_target" | "bad_link" | "cell_none" | "visual_invalid" | "row_too_large" | "block_too_large" | "no_change" | ReviewCode;

/** What was wrong about comments and suggestions. */
type ReviewCode = "char_gone" | "anchors_affected" | "suggestion_open" | "suggestion_none" | "not_proposable" | "decision_too_large";

type RefusalError = Extract<ErrorName, "Conflict" | "InvalidParams">;

const ERRORS: Record<RefusalCode, RefusalError> = {
  guard_mismatch: "Conflict",
  find_none: "Conflict",
  block_gone: "Conflict",
  cell_none: "Conflict",
  char_gone: "Conflict",
  anchors_affected: "Conflict",
  suggestion_open: "Conflict",
  suggestion_none: "Conflict",
  guard_missing: "InvalidParams",
  find_repeats: "InvalidParams",
  not_inline: "InvalidParams",
  blocks_apart: "InvalidParams",
  overlap: "InvalidParams",
  wrong_target: "InvalidParams",
  bad_link: "InvalidParams",
  visual_invalid: "InvalidParams",
  row_too_large: "InvalidParams",
  not_proposable: "InvalidParams",
  decision_too_large: "InvalidParams",
  block_too_large: "InvalidParams",
  no_change: "InvalidParams",
};

/** Why nothing was done, and what is needed to do it. */
export interface ProseRefusal {
  error: RefusalError;
  code: RefusalCode;
  message: string;
  /** What the document has now, where that helps: lines as a read returns them. */
  current?: string;
  /** The op that was refused. */
  opIndex?: number;
}

const MAX_CURRENT = 2000;

const shortened = (text: string): string => (text.length <= MAX_CURRENT ? text : `${text.slice(0, MAX_CURRENT)}…\n(cut: doc_read has the rest)`);

export class Refused extends Error {
  readonly refusal: ProseRefusal;

  constructor(code: RefusalCode, { message, current }: { message: string; current?: string }) {
    super(message);
    this.refusal = { error: ERRORS[code], code, message, ...(current === undefined ? {} : { current: shortened(current) }) };
  }
}

/** What a function returns, or the refusal it throws. */
export const orRefusal = <T>(run: () => T): T | { refusal: ProseRefusal } => {
  try {
    return run();
  } catch (error) {
    if (error instanceof Refused) return { refusal: error.refusal };
    throw error;
  }
};

/** What a result makes when it is not a refusal, or the refusal it is. */
export const unlessRefused = <T extends object, U>(result: T | { refusal: ProseRefusal }, make: (made: T) => U): U | { refusal: ProseRefusal } =>
  "refusal" in result ? result : make(result);

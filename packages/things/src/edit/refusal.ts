import type { LiveRefusal, LiveVerdict } from "@agentpages/protocol";
import type { PropertyCode } from "../properties/check.js";

/** What was wrong with an edit or a merge. */
export type ThingsCode = PropertyCode | "at_twice" | "end_unfit" | "file_none" | "attribute_missing" | "id_taken" | "target_none" | "parent_cycle" | "parent_unfit" | "kind_unknown" | "guard_missing" | "guard_mismatch" | "limit" | "op_form" | "update_form" | "writer_taken";

const ERRORS: Partial<Record<ThingsCode, LiveRefusal["error"]>> = { file_none: "Conflict", target_none: "Conflict", guard_mismatch: "Conflict", limit: "LimitExceeded" };

export class EditRefused extends Error {
  readonly refusal: LiveRefusal;

  constructor(code: ThingsCode, message: string) {
    super(message);
    this.refusal = { error: ERRORS[code] ?? "InvalidParams", code, message };
  }
}

/** What a function returns, or the refusal it throws. */
export const verdictOf = <T>(run: () => T): LiveVerdict<T> => {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    if (error instanceof EditRefused) return { ok: false, refusal: error.refusal };
    throw error;
  }
};

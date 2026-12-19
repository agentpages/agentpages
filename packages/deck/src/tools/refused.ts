import type { LiveRefusal, LiveVerdict } from "@agentpages/protocol";
import { Refused } from "@agentpages/things";

const ERRORS: ReadonlyMap<string, LiveRefusal["error"]> = new Map([
  ["target_none", "Conflict"],
  ["guard_mismatch", "Conflict"],
  ["cell_none", "Conflict"],
]);

export const refusedFor = (code: string, message: string): Refused => new Refused({ error: ERRORS.get(code) ?? "InvalidParams", code, message });

/** What was made, or its refusal thrown. */
export const worked = <T>(verdict: LiveVerdict<T>): T => {
  if (verdict.ok) return verdict.value;
  throw new Refused(verdict.refusal);
};

/** Does something, and changes the refusal that it throws, if it does. */
export const rewording = <T>(run: () => T, reword: (refusal: LiveRefusal) => LiveRefusal): T => {
  try {
    return run();
  } catch (error) {
    throw error instanceof Refused ? new Refused(reword(error.refusal)) : error;
  }
};

/** Does something that is about a field of an op. A refusal says which. */
export const inField = <T>(field: string, run: () => T): T => rewording(run, (refusal) => ({ ...refusal, message: `${field}: ${refusal.message}` }));

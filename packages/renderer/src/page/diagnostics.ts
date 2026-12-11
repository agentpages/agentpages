import { type Diagnostic, MAX_DIAGNOSTIC_LENGTH, MAX_DIAGNOSTICS } from "@agentpages/protocol";
import type { Picture } from "@agentpages/server";

export interface Collected extends Pick<Picture, "diagnostics" | "diagnosticsTruncated"> {}

/** At most two UTF-16 code units make one character. */
const cut = (text: string): string =>
  Array.from(text.slice(0, 2 * MAX_DIAGNOSTIC_LENGTH))
    .slice(0, MAX_DIAGNOSTIC_LENGTH)
    .join("");

const short = (diagnostic: Diagnostic): Diagnostic =>
  diagnostic.kind === "script-error" ? { ...diagnostic, message: cut(diagnostic.message) } : { ...diagnostic, url: cut(diagnostic.url) };

export interface Collector {
  add: (diagnostic: Diagnostic) => void;
  collected: () => Collected;
}

/** Keeps the first 20 diagnostics that differ, however many are added. */
export const createCollector = (): Collector => {
  const kept = new Map<string, Diagnostic>();
  return {
    add: (diagnostic) => {
      if (kept.size > MAX_DIAGNOSTICS) return;
      const shortened = short(diagnostic);
      kept.set(JSON.stringify(shortened), shortened);
    },
    collected: () => ({ diagnostics: [...kept.values()].slice(0, MAX_DIAGNOSTICS), diagnosticsTruncated: kept.size > MAX_DIAGNOSTICS }),
  };
};

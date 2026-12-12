import { type Diagnostic, MAX_DIAGNOSTIC_LENGTH, MAX_DIAGNOSTICS } from "@agentpages/protocol";
import type { Picture } from "@agentpages/server";

export interface Collected extends Pick<Picture, "diagnostics" | "diagnosticsTruncated"> {}

const TOO_LONG = new RegExp(`^(.{${MAX_DIAGNOSTIC_LENGTH}}).*$`, "su");

const cut = (text: string): string => text.replace(TOO_LONG, "$1");

const short = (diagnostic: Diagnostic): Diagnostic =>
  diagnostic.kind === "script-error" ? { ...diagnostic, message: cut(diagnostic.message) } : { ...diagnostic, url: cut(diagnostic.url) };

export interface Collector {
  add: (diagnostic: Diagnostic) => void;
  collected: () => Collected;
}

/** Keeps the first 20 diagnostics that differ, however many are added. */
export const createCollector = (): Collector => {
  const kept = new Map<string, Diagnostic>();
  const state = { truncated: false };
  return {
    add: (diagnostic) => {
      const shortened = short(diagnostic);
      const key = JSON.stringify(shortened);
      if (kept.size < MAX_DIAGNOSTICS) kept.set(key, shortened);
      else state.truncated ||= !kept.has(key);
    },
    collected: () => ({ diagnostics: [...kept.values()], diagnosticsTruncated: state.truncated }),
  };
};

import type { LayoutFinding } from "../findings/types.js";

export interface RenderInput {
  pageId: string;
  part?: string;
  viewport?: { width: number; height: number };
  theme?: "light" | "dark";
  y?: number;
}

export interface RenderResult {
  version: number;
  seq: number;
  settled: boolean;
  image: { mimeType: "image/png"; width: number; height: number };
  page: { width: number; height: number };
  diagnostics: Diagnostic[];
  diagnosticsTruncated: boolean;
}

export type Diagnostic =
  | { kind: "script-error"; message: string }
  | { kind: "request-failed"; url: string; reason: "csp" | "network" | "http"; status?: number }
  | LayoutFinding;

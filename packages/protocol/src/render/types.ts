import type { LayoutFinding } from "../findings/types.js";

/** A part of a rectangle, each number a share of its width or its height from 0 to 1. */
export interface RenderCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A block of a page, or the part of it that `crop` says. */
export interface RenderBlock {
  id: string;
  crop?: RenderCrop;
}

export interface RenderInput {
  pageId: string;
  part?: string;
  viewport?: { width: number; height: number };
  theme?: "light" | "dark";
  y?: number;
  block?: RenderBlock;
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

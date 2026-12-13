import { type DeckEditParams, type DeckEditResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Page } from "../pages/records.js";
import { corrupt, type Memory, parsed } from "../pipeline/index.js";
import type { Renderer } from "../ports/renderer.js";
import { layoutOf } from "../render/layout.js";
import { layoutText } from "../render/layout-text.js";

/** An edit that is stored, and whose slides nobody looked at yet. */
export interface StoredEdit {
  result: Omit<DeckEditResult, "layout">;
  /** The slides that it made or changed. */
  slides: string[];
  page: Page["info"];
}

const isText = (value: unknown): value is string => typeof value === "string";

const idsIn = (value: unknown): string[] => (Array.isArray(value) && value.every(isText) ? value : corrupt());

/** The record of an edit has which slides to look at, and never what they look like. */
export const EDIT_MEMORY: Memory<DeckEditParams, Page, StoredEdit> = {
  kept: ({ result, slides }) => ({ result, slides }),
  recalled: (_, { kept, context: { target } }) =>
    Promise.resolve({ result: parsed(TOOL_SCHEMAS.deck_edit.result, kept.result), slides: idsIn(kept.slides), page: target.info }),
};

/** The answer to an edit, with what looks wrong on its slides. */
export const lookedAt = async ({ result, slides, page }: StoredEdit, renderer: Renderer | undefined): Promise<DeckEditResult> => {
  if (slides.length === 0) return result;
  const layout = layoutText(await layoutOf(renderer, { page, parts: slides }), { seq: result.seq, slides });
  return layout === undefined ? result : { ...result, layout };
};

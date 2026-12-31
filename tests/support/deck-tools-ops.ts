import type { DeckFill, DeckOp } from "@agentpages/protocol";

/** The ids of the deck that `PILOT` writes. */
export const PILOT_IDS = ["s1", "s2", "s3", "a", "b", "c", "d", "g", "e", "f", "h", "i"];

/** Adds a section at the end with some slides, titled by its id. */
export const sectionOf = (id: string, ...slides: string[]): DeckOp => ({ op: "insert", at: { deck: true }, side: "end", content: { section: { id, title: `Part ${id}`, slides } } });

/** Sets the theme. */
export const themed = (attrs: Record<string, unknown>): DeckOp => ({ op: "set", target: { theme: true }, attrs });

/** Writes a slide or an element anew, whatever its hash. */
export const rewritten = (target: { slide: string } | { element: string }, html: string): DeckOp => ({ op: "replace", target, content: { html }, force: true });

/** Adds slides from layouts at the end. */
export const filled = (...slides: DeckFill[]): DeckOp => ({ op: "insert", at: { deck: true }, side: "end", content: { slides } });

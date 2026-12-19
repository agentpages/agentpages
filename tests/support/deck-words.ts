import type { DeckOp } from "@agentpages/protocol";
import { type AgentDeck, newDeck } from "./deck-tools.ts";

/** A slide with each thing that holds words. */
export const PLAN = `<section id="s1">
<h1 id="t">Harbour plan</h1>
<p id="p" style="font-size:32px">We move the <i>pilot</i> by six weeks. Ana owns the pilot.</p>
<ul id="l"><li>Costs fell 12%</li><li>Two ports opened<ul><li>Delft</li></ul></li><li>Ana leads sales</li></ul>
<table id="q"><tr><th>Year</th><th>Cost</th><th>Note</th></tr><tr><td>2026</td><td>10</td><td>high</td></tr><tr><td>2027</td><td>8</td><td></td></tr></table>
<chart id="c">{"mark":"bar","x":"year","y":["cost"]}

year,cost
2031,10</chart>
<aside><p>Welcome all.</p><p>Mention the ferry.</p></aside>
</section>`;

export const text = (words: string): { text: string } => ({ text: words });

export const html = (words: string): { html: string } => ({ html: words });

/** An element after some ops, without the tag around it. */
export const after = async (id: string, ...ops: DeckOp[]): Promise<string> => {
  const deck = await newDeck(PLAN);
  await deck.edit(...ops);
  return innerOf(deck, id);
};

export const innerOf = async (deck: AgentDeck, id: string): Promise<string> => (await deck.read({ kind: "element", id })).replace(/^(?:@.*\n)+<[^>]+>/u, "").replace(/<\/\w+>$/u, "");

export const cell = (row: number, col: number): { element: string; row: number; col: number } => ({ element: "q", row, col });

/** The rows of the table, each with its cells. */
export const rowsIn = (inner: string): string[] => [...inner.matchAll(/<tr>(.*)<\/tr>/gu)].map(([, cells = ""]) => cells);

/** An op that is refused, and what the refusal says. */
export type Refusal = [code: string, error: string, op: unknown, says: RegExp];

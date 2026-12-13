import { asAgent, passForYjs, sameYjs, seeded, together, type Typist } from "./doc-company.ts";
import { docEdit } from "./documents.ts";
import type { LiveDoc } from "./live-doc.ts";
import { inTurn } from "./store.ts";

export { passForYjs };

export type Opened = Typist["opened"];

/** A document that two people have open. */
export interface Pair {
  doc: LiveDoc<Opened>;
  one: Typist;
  two: Typist;
}

/** Opens a document for two people, into which an agent writes some contents one after the other. */
export const pairOn = async (contents: readonly Record<string, string>[], { seed, maxUpdateBytes }: { seed: number; maxUpdateBytes?: number }): Promise<Pair> => {
  sameYjs(seed);
  const doc = await together({ viewers: [0, 1], random: seeded(seed), ...(maxUpdateBytes === undefined ? {} : { maxUpdateBytes }) });
  const [one, two] = doc.people;
  if (one === undefined || two === undefined) throw new Error("Nobody opened the document.");
  await inTurn([...contents.entries()], ([at, content]) => asAgent(doc, docEdit(700 + at, { op: "insert", at: { root: true }, side: "end", content })));
  await doc.rest();
  return { doc, one, two };
};

/** The blocks that a person sees, each as its text. */
export const linesOf = ({ opened: { view } }: Typist): string[] => view.state.doc.children.map(({ textContent }) => textContent);

export type Side = "start" | "end";

/** Moves so much of a document from a place on before all else, or after it, as one change. */
export const movePart = ({ view }: Opened, { from, size, side }: { from: number; size: number; side: Side }): void => {
  const { tr, doc } = view.state;
  tr.insert({ start: 0, end: doc.content.size }[side], doc.slice(from, from + size).content);
  view.dispatch(tr.delete(tr.mapping.map(from), tr.mapping.map(from + size, -1)));
};

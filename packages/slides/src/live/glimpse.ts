import type { State } from "@agentpages/client";
import type { SlideElement } from "@agentpages/deck";
import { DATA, DECK, MAIN, SLIDES, WORDS } from "@agentpages/protocol";
import { runsOf } from "../place/order.js";
import { Copy } from "./copy.js";

const nothing = (): void => {};

/** A first reading of a deck, which nobody changes. */
interface Glimpse {
  state: State;
  copy: Copy;
}

const within = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [one, ...within(one.children)]);

/** Reads the rows of a chart or the source of a drawing. Resolves with whether it could. */
const heldData = async ({ state, copy }: Glimpse, id: string): Promise<boolean> => {
  const got = await state.get({ scope: "page", collection: DATA, id });
  if (!got.ok || got.value === null) return false;
  return copy.add(got.value);
};

const heldBy = (glimpse: Glimpse, { id, kind }: SlideElement): Promise<boolean>[] => {
  if (kind === "text") return [glimpse.copy.open({ collection: WORDS, id })];
  return kind === "chart" || kind === "drawing" ? [heldData(glimpse, id)] : [];
};

/** Reads a slide and what it holds. Resolves with whether it could read all of it. */
const slideRead = async (glimpse: Glimpse, id: string): Promise<boolean> => {
  const { copy } = glimpse;
  if (!(await copy.open({ collection: SLIDES, id }))) return false;
  const held = await Promise.all(within(copy.slide(id)?.elements ?? []).flatMap((element) => heldBy(glimpse, element)));
  return held.every(Boolean);
};

/** Reads what the first slide of a deck shows, and nothing else. Resolves with nothing when there is none, or not all of it could be read. */
export const glimpseOf = async (state: State): Promise<Copy | undefined> => {
  const copy = new Copy({ state, written: nothing });
  if (!(await copy.open({ collection: DECK, id: MAIN }))) return undefined;
  const [first] = runsOf(copy.deck(MAIN)?.outline ?? []).flatMap(({ slides }) => slides);
  return first !== undefined && (await slideRead({ state, copy }, first.id)) ? copy : undefined;
};

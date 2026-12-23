import { type Gathering, seeded, together, type Typist } from "./doc-company.ts";
import type { LiveDoc } from "./live-doc.ts";
import { call, committed } from "./store.ts";

/** The second tab of a play. */
export const SECOND = "t2";

const NAMES: Record<string, string> = { main: "Tab 1", [SECOND]: "Budget" };

export const SECOND_TAB = { op: "put", collection: "tabs", id: SECOND, data: { name: NAMES[SECOND], order: 1 } };

/** Clicks the name of a tab, as a person does who opens it. */
export const openTab = ({ opened: { element } }: Typist, tab: string): void => {
  const name = [...element.querySelectorAll("nav button")].find((button) => button.textContent === NAMES[tab]);
  if (!(name instanceof HTMLElement)) throw new TypeError(`There is no tab ${tab} to click.`);
  name.click();
};

/** A document with two tabs, and the one person who has it open. */
export const withTwoTabs = async (sources: Gathering["sources"] = {}): Promise<{ doc: LiveDoc<Typist["opened"]>; person: Typist }> => {
  const doc = await together({ viewers: [0], random: seeded(1), sources });
  await call(doc.target, committed(6999, [SECOND_TAB]));
  await doc.rest();
  const [person] = doc.people;
  if (person === undefined) throw new Error("Nobody has the document open.");
  return { doc, person };
};

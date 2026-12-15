import type { Typist } from "./doc-company.ts";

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

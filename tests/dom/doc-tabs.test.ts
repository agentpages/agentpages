import { expect, test } from "vitest";
import { readByAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { call, committed } from "../support/store.ts";
import { openTab, SECOND, SECOND_TAB } from "../support/tab-acts.ts";

/** A document with two tabs, and the one person who has it open. */
const withTwoTabs = async (): Promise<{ doc: LiveDoc<Typist["opened"]>; person: Typist }> => {
  const doc = await together([0], seeded(1));
  await call(doc.target, committed(6999, [SECOND_TAB]));
  await doc.rest();
  const [person] = doc.people;
  if (person === undefined) throw new Error("Nobody has the document open.");
  return { doc, person };
};

test("[REL-18] [PROSE-43] what a person types while a save is on its way is saved, though they open another tab at once", async () => {
  const { doc, person } = await withTwoTabs();
  const { view, flush } = person.opened;

  view.dispatch(view.state.tr.insertText("one ", 1));
  flush();
  view.dispatch(view.state.tr.insertText("two", 5));
  openTab(person, SECOND);
  await doc.rest();

  expect(await readByAgent(doc, "main")).toContain("one two");
});

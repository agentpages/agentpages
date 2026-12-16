import { expect, test } from "vitest";
import { asAgent, readByAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { call, committed } from "../support/store.ts";
import { openTab, SECOND, SECOND_TAB } from "../support/tab-acts.ts";

/** A document with two tabs, and the one person who has it open. */
const withTwoTabs = async (): Promise<{ doc: LiveDoc<Typist["opened"]>; person: Typist }> => {
  const doc = await together({ viewers: [0], random: seeded(1) });
  await call(doc.target, committed(6999, [SECOND_TAB]));
  await doc.rest();
  const [person] = doc.people;
  if (person === undefined) throw new Error("Nobody has the document open.");
  return { doc, person };
};

/** A person who typed "one two", the second word while the first was being saved, and opened another tab at once. */
const leavingMidSave = async (): Promise<{ doc: LiveDoc<Typist["opened"]>; person: Typist }> => {
  const { doc, person } = await withTwoTabs();
  const { view, flush } = person.opened;
  view.dispatch(view.state.tr.insertText("one ", 1));
  flush();
  view.dispatch(view.state.tr.insertText("two", 5));
  openTab(person, SECOND);
  return { doc, person };
};

test("[REL-18] [PROSE-43] what a person types while a save is on its way is saved, though they open another tab at once", async () => {
  const { doc } = await leavingMidSave();
  await doc.rest();

  expect(await readByAgent(doc, "main")).toContain("one two");
});

test("[PROSE-43] what an agent writes in a tab that a person left, and that is still being saved, does not show in the tab they opened", async () => {
  const { doc, person: { opened: { view } } } = await leavingMidSave();
  await doc.pass(0);
  await asAgent(doc, docEdit(5000, { op: "insert", at: { root: true }, side: "end", content: { markdown: "three" } }));
  await doc.pass(200);
  await doc.rest();

  expect([view.state.doc.textContent, await readByAgent(doc, SECOND)]).toStrictEqual(["", expect.not.stringContaining("three")]);
  expect(await readByAgent(doc, "main")).toMatch(/one two[^]*three/u);
});

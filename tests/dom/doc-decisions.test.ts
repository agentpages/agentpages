import { expect, test } from "vitest";
import { caretAfter } from "../support/doc-caret.ts";
import { asAgent, readByAgent, together, type Typist } from "../support/doc-company.ts";
import { page, told } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import type { LiveDoc } from "../support/live-doc.ts";
import { seeded } from "../support/random.ts";
import { inTurn } from "../support/store.ts";

/** Decides on the suggestion at some words, from its card. */
const deciding = ({ opened }: Typist, [words, decision]: [string, string | undefined]): void => {
  caretAfter(opened, words);
  [...opened.element.querySelectorAll<HTMLButtonElement>(".card button")].find(({ textContent }) => textContent === decision)?.click();
};

/** A document of some people in which an agent suggests another word. */
const suggestedTo = async (people: number): Promise<LiveDoc<Typist["opened"]>> => {
  const doc = await together({ viewers: Array.from({ length: people }, (_, at) => at), random: seeded(1) });
  await asAgent(doc, docEdit(4001, { op: "insert", at: { root: true }, side: "end", content: { text: "We ship on Friday." } }));
  const [tool, params] = docEdit(4002, { op: "replace", target: { find: "Friday" }, content: { text: "Monday" } });
  await asAgent(doc, [tool, { ...params, suggest: true }]);
  await doc.rest();
  return doc;
};

/** Lets people decide while nobody is connected, then connects them one after the other. Returns what each is told then. */
const decidedApart = async ({ people, pass }: LiveDoc<Typist["opened"]>, decisions: readonly string[]): Promise<unknown[]> => {
  for (const person of people) person.way = "down";
  people.forEach((person, at) => { deciding(person, ["Mon", decisions[at]]); });
  await inTurn(people, async (person) => {
    person.way = "up";
    await pass(5000);
  });
  return people.map(({ opened }) => told(opened));
};

test.each([
  { decisions: ["Accept", "Reject"], kept: "We ship on Monday." },
  { decisions: ["Reject", "Accept"], kept: "We ship on Friday." },
])("[DOC-68] [PROSE-38] one accepts a suggestion while another rejects it: $kept is there for everyone, and whoever was second is told for a while", async ({ decisions, kept }) => {
  const doc = await suggestedTo(2);
  const said = await decidedApart(doc, decisions);
  await doc.rest();

  expect(doc.people.map(({ opened }) => page(opened).map((line) => line.replaceAll("|", "")))).toStrictEqual([[kept], [kept]]);
  expect(await readByAgent(doc)).toContain(`\n${kept}`);
  expect(said).toStrictEqual(["", expect.stringContaining("that decision stands")]);
  expect(doc.people.map(({ opened }) => told(opened))).toStrictEqual(["", ""]);
});

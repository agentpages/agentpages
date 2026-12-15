import { spansOf, yjsOf } from "@agentpages/prose";
import { expect, test } from "vitest";
import { seeded, together, type Typist } from "../support/doc-company.ts";
import { press } from "../support/doc-editor.ts";

const HERE = "https://a.io";

type Opened = Typist["opened"];

const linksIn = ({ element }: Opened): (string | null)[] => [...element.querySelectorAll("a")].map(({ textContent }) => textContent);

const link = ({ view }: Opened, [from, to]: [number, number]): void => {
  const { tr, schema } = view.state;
  view.dispatch(tr.addMark(from, to, schema.mark("link", { href: HERE })));
};

interface Pair {
  one: Opened;
  other: Opened;
  /** The links that each of them sees, once everything arrived. */
  seen: () => Promise<(string | null)[][]>;
  /** How many entries the Store has. */
  entries: () => Promise<number>;
}

/** Two people at a document in which the first one wrote some words, and made one of them a link. */
const pair = async (seed: number): Promise<Pair> => {
  const doc = await together({ viewers: [0, 1], random: seeded(seed) });
  const [one, other] = doc.people.map(({ opened }) => opened);
  if (one === undefined || other === undefined) throw new Error("Nobody opened the document.");
  one.view.dispatch(one.view.state.tr.insertText("one two three", 1));
  await doc.rest();
  link(one, [5, 8]);
  return {
    one,
    other,
    seen: async () => {
      await doc.rest();
      return [linksIn(one), linksIn(other)];
    },
    entries: async () => {
      const body = await doc.stored();
      return body === undefined ? 0 : spansOf(yjsOf(body)).size;
    },
  };
};

test("[PROSE-34] a link that a person makes is a link for others, undo takes it back for all, and redo brings it back", async () => {
  const { one, seen, entries } = await pair(1);

  expect(await seen()).toStrictEqual([["two"], ["two"]]);

  press(one, "Ctrl-z");

  expect(await seen()).toStrictEqual([[], []]);
  expect(await entries()).toBe(0);

  press(one, "Ctrl-y");

  expect(await seen()).toStrictEqual([["two"], ["two"]]);
});

test("[PROSE-34] words typed in a link are part of it, in one more entry however many letters they are", async () => {
  const { one, seen, entries } = await pair(2);
  ["w", "x", "y", "z"].forEach((letter, at) => { one.view.dispatch(one.view.state.tr.insertText(letter, 6 + at)); });

  expect(await seen()).toStrictEqual([["twxyzwo"], ["twxyzwo"]]);
  expect(await entries()).toBe(2);
});

test("[PROSE-34] a link whose words another person takes away and brings back by undo is there again", async () => {
  const { other, seen } = await pair(3);
  await seen();
  other.view.dispatch(other.view.state.tr.delete(4, 9));

  expect(await seen()).toStrictEqual([[], []]);

  press(other, "Ctrl-z");

  expect(await seen()).toStrictEqual([["two"], ["two"]]);
});

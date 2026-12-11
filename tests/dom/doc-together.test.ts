import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { TextSelection } from "prosemirror-state";
import { expect, onTestFinished, test } from "vitest";
import { page, press } from "../support/doc-editor.ts";
import { type LiveDoc, liveDoc, type Person, type Way } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

/** The bytes of Node, which the Store of the test and its storage both use, in place of those of the DOM. */
const BYTES: unknown = Object.getPrototypeOf(Buffer);

Object.assign(globalThis, { Uint8Array: BYTES });

type Random = () => number;

/** Numbers that look random and are the same in every run. */
const seeded = (seed: number): Random => {
  let state = seed + 1;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};

type Typist = Person<DocEditor & { element: HTMLElement }>;

const together = (people: number, random: Random): Promise<LiveDoc<Typist["opened"]>> =>
  liveDoc({
    people,
    random,
    open: (tools) => {
      const element = document.createElement("main");
      document.body.append(element);
      const editor = mountDocEditor(element, tools);
      onTestFinished(() => {
        editor.close();
        element.remove();
      });
      return { ...editor, element };
    },
  });

/** The letters that were typed: each is another one, and none is of an alphabet. */
const typedIn = (text: string): string[] => Array.from(text).filter((letter) => (letter.codePointAt(0) ?? 0) >= 0x34_00);

const lettersIn = ({ opened }: Typist): Set<string> => new Set(typedIn(opened.view.state.doc.textContent));

const pageOf = ({ opened }: Typist): string[] => page(opened).map((line) => line.replaceAll("|", ""));

/** A play: what was typed, and what was taken back by whoever saw it. */
interface Play {
  doc: LiveDoc<Typist["opened"]>;
  random: Random;
  typed: Set<string>;
  removed: Set<string>;
}

const below = (random: Random, count: number): number => Math.floor(random() * count);

const placeCaret = ({ opened: { view } }: Typist, random: Random): void => {
  const { doc } = view.state;
  const at = below(random, Math.min(4, doc.childCount));
  const start = doc.children.slice(0, at).reduce((pos, { nodeSize }) => pos + nodeSize, 1);
  const inBlock = [0, doc.child(at).content.size, below(random, doc.child(at).content.size + 1)];
  const pos = start + (inBlock[below(random, 3)] ?? 0);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, pos)));
};

const typeLetter = ({ typed, random }: Play, person: Typist): void => {
  placeCaret(person, random);
  const { view } = person.opened;
  const word = Array.from({ length: 1 + below(random, 3) }, (_each, at) => String.fromCodePoint(0x34_00 + typed.size + at));
  word.forEach((letter) => {
    typed.add(letter);
    view.dispatch(view.state.tr.insertText(letter));
  });
};

const undo = ({ removed }: Play, person: Typist): void => {
  const before = lettersIn(person);
  press(person.opened, "Ctrl-z");
  const after = lettersIn(person);
  before.forEach((letter) => {
    if (!after.has(letter)) removed.add(letter);
  });
};

const pressing =
  (...keys: string[]) =>
  ({ random }: Play, person: Typist): void => {
    placeCaret(person, random);
    keys.forEach((key) => {
      press(person.opened, key);
    });
  };

const joining = ({ random }: Play, person: Typist): void => {
  placeCaret(person, random);
  const { view } = person.opened;
  const { $from } = view.state.selection;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, $from.start())));
  press(person.opened, "Backspace");
};

const WAYS: Way[] = ["up", "up", "up", "down", "deaf", "behind"];

const ACTS: ((play: Play, person: Typist) => void)[] = [
  ...Array.from({ length: 10 }, () => typeLetter),
  pressing("Enter"),
  pressing("Enter", "Tab"),
  pressing("Tab"),
  pressing("Shift-Tab"),
  pressing("Ctrl-Shift-9"),
  pressing("Ctrl-Enter"),
  pressing("Ctrl-Alt-2"),
  joining,
  joining,
  undo,
  undo,
  ({ random }, person) => {
    person.way = WAYS[below(random, WAYS.length)] ?? "up";
  },
];

const turn = async (play: Play): Promise<void> => {
  const { doc, random } = play;
  const person = doc.people[below(random, doc.people.length)];
  if (person !== undefined) ACTS[below(random, ACTS.length)]?.(play, person);
  if (random() < 0.5) await doc.pass(below(random, 400));
};

const played = async (seed: number): Promise<Play> => {
  const random = seeded(seed);
  const play: Play = { doc: await together(2, random), random, typed: new Set(), removed: new Set() };
  await inTurn(Array.from({ length: 120 }), () => turn(play));
  await play.doc.rest();
  return play;
};

/** What of a play should be there in the end and is not. */
const lostIn = ({ typed, removed }: Play, person: Typist): string[] => {
  const there = lettersIn(person);
  return [...typed].filter((letter) => !removed.has(letter) && !there.has(letter));
};

const storedIn = async ({ doc }: Play): Promise<string[]> => [...new Set(typedIn((await doc.stored())?.toJSON() ?? ""))].toSorted();

const SEEDS = Array.from({ length: 20 }, (_each, seed) => seed * 7919 + 3);

test.each(SEEDS)("[LIVE-3] two people write one document over a bad network, and both have all of it (play %i)", async (seed) => {
  const play = await played(seed);
  const { people, reported } = play.doc;
  const [pages, stored] = [people.map(pageOf), await storedIn(play)];

  expect(pages[0]).toStrictEqual(pages[1]);
  expect(people.map((person) => [...lettersIn(person)].toSorted())).toStrictEqual([stored, stored]);
  expect(people.flatMap((person) => lostIn(play, person))).toStrictEqual([]);
  expect(reported).toStrictEqual([]);
});

/** Every person splits the first block at once, each after so many letters. */
const splitAll = ({ people }: LiveDoc<Typist["opened"]>, offsets: number[]): void => {
  people.forEach(({ opened }, at) => {
    const { view } = opened;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1 + (offsets[at] ?? 0))));
    press(opened, "Enter");
  });
};

/** A page with one line that two people see. */
const withLine = async (words: string): Promise<LiveDoc<Typist["opened"]>> => {
  const doc = await together(2, seeded(5));
  const [first] = doc.people;
  first?.opened.view.dispatch(first.opened.view.state.tr.insertText(words, 1));
  await doc.rest();
  return doc;
};

test.each([[4, 4], [4, 8], [8, 4], [0, 4]])("[PROSE-19] two people who split one block at once, after %i and %i letters, do not see its words twice", async (...offsets) => {
  const doc = await withLine("one two three four");
  splitAll(doc, offsets);
  await doc.rest();

  expect(doc.people.map((person) => person.opened.view.state.doc.textContent)).toStrictEqual(Array.from({ length: 2 }, () => "one two three four"));
});

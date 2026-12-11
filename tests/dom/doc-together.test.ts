import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { TextSelection } from "prosemirror-state";
import { expect, onTestFinished, test } from "vitest";
import { page, press } from "../support/doc-editor.ts";
import { type LiveDoc, liveDoc, type Person, type Way } from "../support/live-doc.ts";
import { inTurn } from "../support/store.ts";

/** The bytes of Node, which the Store of the test and its storage both use, in place of those of the DOM. */
Object.assign(globalThis, { Uint8Array: Object.getPrototypeOf(Buffer) });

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

const lettersIn = ({ opened }: Typist): Set<string> => new Set([...opened.view.state.doc.textContent].filter((letter) => letter >= "㐀"));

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
  Array.from({ length: 1 + below(random, 3) }, () => {
    const letter = String.fromCodePoint(0x34_00 + typed.size);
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

const SEEDS = Array.from({ length: 20 }, (_each, seed) => seed * 7919 + 3);

test.each(SEEDS)("two people write one document over a bad network, and both have all of it (play %i)", async (seed) => {
  const { doc, typed, removed } = await played(seed);
  const [ann, ben] = doc.people;
  if (ann === undefined || ben === undefined) throw new Error("Nobody came.");
  const stored = [...((await doc.stored())?.toString() ?? "")].filter((letter) => letter >= "㐀");

  expect(pageOf(ann)).toStrictEqual(pageOf(ben));
  expect([...lettersIn(ann)].toSorted()).toStrictEqual([...new Set(stored)].toSorted());
  expect([...typed].filter((letter) => !removed.has(letter) && !lettersIn(ann).has(letter))).toStrictEqual([]);
  expect(doc.reported).toStrictEqual([]);
});

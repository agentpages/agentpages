import type { Node, ResolvedPos } from "prosemirror-model";
import { Selection, TextSelection } from "prosemirror-state";
import type { Random, Typist } from "./doc-company.ts";
import { paste, press } from "./doc-editor.ts";
import type { Way } from "./live-doc.ts";
import { below, lettersIn, newWord, note, type Play, type Turns } from "./play.ts";

/** What a person does in a turn. */
export type Act = Turns["people"][number];

/** A position, or the one before it when it is within an emoji. */
export const wholeLetter = (doc: Node, pos: number): number => pos - Number(/^[\uDC00-\uDFFF]/u.test(doc.textBetween(pos, Math.min(doc.content.size, pos + 1))));

const posOf = (doc: Node, at: number): number => doc.children.slice(0, at).reduce((pos, { nodeSize }) => pos + nodeSize, 0);

const placeCaret = ({ opened: { view } }: Typist, random: Random): void => {
  const { doc } = view.state;
  const texts = [...doc.children.keys()].filter((at) => doc.child(at).isTextblock).slice(0, 4);
  const at = texts[below(random, texts.length)] ?? 0;
  const { size } = doc.child(at).content;
  const pos = posOf(doc, at) + 1 + ([0, size, below(random, size + 1)][below(random, 3)] ?? 0);
  view.dispatch(view.state.tr.setSelection(Selection.near(doc.resolve(wholeLetter(doc, pos)))));
};

/** Types a word where the person's caret is, and returns it. */
const typeOn = (play: Play, { opened: { view } }: Typist): string => {
  const word = newWord(play);
  word.forEach((letter) => {
    view.dispatch(view.state.tr.insertText(letter));
  });
  return word.join("");
};

/** Types on where the person's caret is, and keeps all that each person said. */
export const goingOn =
  (said: Map<Typist, string>): Act =>
  (play, person) => {
    said.set(person, (said.get(person) ?? "") + typeOn(play, person));
  };

const typeLetter = (play: Play, person: Typist): void => {
  placeCaret(person, play.random);
  typeOn(play, person);
};

const pasteBlocks = (play: Play, person: Typist): void => {
  if (!person.opened.view.editable) return;
  placeCaret(person, play.random);
  const [first, second] = [newWord(play), newWord(play)].map((word) => word.join(""));
  paste(person.opened, { html: `<p>${first}</p><ul><li>${second}</li></ul>`, text: `${first}\n${second}` });
};

export const taking =
  (act: (play: Play, person: Typist) => void) =>
  (play: Play, person: Typist): void => {
    const before = lettersIn(person);
    act(play, person);
    note(play, [before, lettersIn(person)]);
  };

const undo = taking((_, { opened }) => {
  press(opened, "Ctrl-z");
});

/** Puts the caret somewhere, and says where. */
const caretIn = (person: Typist, random: Random): { view: Typist["opened"]["view"]; $from: ResolvedPos } => {
  placeCaret(person, random);
  const { view } = person.opened;
  return { view, $from: view.state.selection.$from };
};

const erase = taking(({ random }, person) => {
  const { view, $from } = caretIn(person, random);
  view.dispatch(view.state.tr.delete($from.pos, wholeLetter(view.state.doc, Math.min($from.end(), $from.pos + 2))));
});

export const moveBlock = ({ random }: Play, { opened: { view } }: Typist): void => {
  const { doc } = view.state;
  const block = doc.child(below(random, doc.childCount));
  const start = posOf(doc, doc.children.indexOf(block));
  const edit = view.state.tr.delete(start, start + block.nodeSize);
  view.dispatch(edit.insert(posOf(edit.doc, below(random, edit.doc.childCount + 1)), block));
};

/** Presses keys once the person has put the caret, or a selection, somewhere. */
export const pressingAt =
  (place: (person: Typist, random: Random) => void) =>
  (...keys: string[]): Act =>
  ({ random }, person) => {
    place(person, random);
    keys.forEach((key) => {
      press(person.opened, key);
    });
  };

const pressing = pressingAt(placeCaret);

const joining = ({ random }: Play, person: Typist): void => {
  const { view, $from } = caretIn(person, random);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, $from.start())));
  press(person.opened, "Backspace");
};

const WAYS: Way[] = ["up", "up", "up", "down", "deaf", "behind"];

export const changeWay: Act = ({ random }, person) => {
  person.way = WAYS[below(random, WAYS.length)] ?? "up";
};

export const ACTS: Act[] = [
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
  erase,
  pasteBlocks,
  moveBlock,
  changeWay,
];

export const redo = taking((_, { opened }) => {
  press(opened, "Ctrl-y");
});

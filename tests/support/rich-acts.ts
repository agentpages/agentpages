import type { DocOp } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import type { Random, Typist } from "./doc-company.ts";
import { press } from "./doc-editor.ts";
import { actingAsAgent, type BlockRead } from "./play-agent.ts";
import { type Act, pressingAt, taking, wholeLetter } from "./play-people.ts";
import { below, lettersIn, newWord, type Play } from "./play.ts";

/** Puts the caret somewhere in the first blocks, or selects from there on, into the blocks after too. */
const selectSome = ({ opened: { view } }: Typist, random: Random): void => {
  const { doc } = view.state;
  const from = wholeLetter(doc, below(random, Math.min(40, doc.content.size)));
  const to = wholeLetter(doc, Math.min(doc.content.size, from + below(random, 3) * below(random, 8)));
  view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))));
};

const pressing = pressingAt(selectSome);

/** Chooses something from the menu that a slash opens. */
const choosing =
  (name: string): Act =>
  ({ random }, person) => {
    selectSome(person, random);
    const { view } = person.opened;
    const { $head } = view.state.selection;
    view.dispatch(view.state.tr.setSelection(TextSelection.near($head)));
    view.dispatch(view.state.tr.insertText(` /${name}`));
    press(person.opened, "Enter");
  };

const clicking =
  (...names: string[]): Act =>
  ({ random }, { opened: { element } }) => {
    const name = names[below(random, names.length)];
    [...element.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === name)?.click();
  };

const UP = "Shift-Alt-ArrowUp";

const DOWN = "Shift-Alt-ArrowDown";

/** What a person does to the look and the order of a document. None of it takes a word away or writes one twice. */
export const RICH_ACTS: readonly Act[] = [
  pressing("Ctrl-b"),
  pressing("Ctrl-u"),
  pressing("Ctrl-Shift-h"),
  pressing("Ctrl-Shift-7"),
  pressing("Ctrl-Shift-e"),
  pressing(UP),
  pressing(UP, UP, UP),
  pressing(DOWN),
  pressing(DOWN, DOWN),
  choosing("toggle"),
  choosing("quote"),
  choosing("code"),
  choosing("divider"),
  choosing("toc"),
  (play, person) => {
    const before = lettersIn(person);
    choosing("footnote")(play, person);
    [...lettersIn(person)].filter((atom) => !before.has(atom)).forEach((atom) => { play.typed.add(atom); });
  },
  clicking("Serif", "Mono", "Wide", "Normal"),
];

/** Takes the selected blocks away, from their menu. */
export const removeBlocks: Act = taking((play, person) => {
  pressing("Ctrl-/")(play, person);
  clicking("Delete")(play, person);
});

/** What gives a document another shape, and takes no word away. */
export const shapesOf = (play: Play, blocks: BlockRead[]): DocOp[] => {
  const at = below(play.random, blocks.length);
  const idAt = (place: number): string => blocks[place % blocks.length]?.id ?? "none";
  const id = idAt(at);
  const [target, both, beside] = [{ blocks: [id] }, { blocks: [id, idAt(at + 1)] }, { blocks: [idAt(at * 7 + 3)] }];
  const words = blocks[at]?.words ?? [];
  const [word, more] = [newWord(play).join(""), newWord(play).join("")];
  return [
    { op: "split", target: { find: words.slice(0, Math.ceil(words.length / 2)).join(""), within: id } },
    { op: "split", target: { find: words.slice(0, Math.ceil(words.length / 3)).join(""), within: id } },
    { op: "move", target, at: beside, side: "after" },
    { op: "move", target: both, at: beside, side: "before" },
    { op: "move", target, at: beside, side: "end" },
    { op: "move", target, at: { root: true }, side: "start" },
    { op: "join", target: both },
    { op: "join", target: both },
    { op: "set", target, kind: "toggle", align: "right" },
    { op: "format", target: { find: words.slice(0, 2).join(""), within: id }, link: "https://a.io" },
    { op: "format", target, link: false },
    { op: "set", target, level: 3 },
    { op: "set", target: { root: true }, font: "serif" },
    { op: "format", target, bold: true, highlight: "green" },
    { op: "insert", at: target, side: "after", content: { markdown: `${word}[^1]\n\n[^1]: ${more}` } },
  ];
};

/** An agent gives a document another shape. */
export const shapeAsAgent = actingAsAgent({ takes: false, opsOf: shapesOf });

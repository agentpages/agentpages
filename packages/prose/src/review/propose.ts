import { Fragment, type Node, Slice } from "prosemirror-model";
import { AddMarkStep, AttrStep, RemoveMarkStep, ReplaceAroundStep, ReplaceStep, type Step, Transform } from "prosemirror-transform";
import { nameOf } from "../model/flat.js";
import { identified, namingIn, type Random } from "../model/ids.js";
import { attrsProposed, elsewhereIn, keyOf, pairProposed } from "./compare.js";
import { type AuthoredSuggestion, nodeFrom } from "./marks.js";
import { placeIn, type Proposing, replaced } from "./strike.js";

/** One step of an edit, and the document before and after it. */
interface Stepping {
  step: Step;
  was: Node;
  now: Node;
}

const styled = (proposing: Proposing, step: AddMarkStep | RemoveMarkStep): void => {
  const { edit } = proposing;
  const [from, to] = [placeIn(proposing, [step.from, 1]), placeIn(proposing, [step.to, -1])];
  if (step instanceof AddMarkStep) edit.addMark(from, to, step.mark);
  else edit.removeMark(from, to, step.mark);
};

/** Proposes what a node becomes. What it is named by is no change of it. */
const nodeProposed = (proposing: Proposing, { was, now, pos }: Pick<Stepping, "was" | "now"> & { pos: number }): void => {
  const [before, after] = [nodeFrom(was, pos), nodeFrom(now, pos)];
  for (const name of ["id", "column"]) proposing.edit.setNodeAttribute(placeIn(proposing, [pos, 1]), name, after.attrs[name]);
  attrsProposed(proposing, { was: before, now: after, pos });
};

/** Proposes what one step does. The styles of words, and what a document looks like, change at once. */
const stepProposed = (proposing: Proposing, { step, was, now }: Stepping): void => {
  if (step instanceof ReplaceStep) replaced(proposing, step);
  else if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) styled(proposing, step);
  else if (step instanceof AttrStep) nodeProposed(proposing, { was, now, pos: step.pos });
  else if (step instanceof ReplaceAroundStep) nodeProposed(proposing, { was, now, pos: step.from });
  else proposing.edit.step(step);
};

/** The blocks that a slice holds whole, and what is in them. One that is open, as a split has it, is a part of one that stays. */
const wholeIn = ({ content, openStart, openEnd }: Slice): Node[] =>
  content.content.flatMap((node, at): Node[] => {
    const [start, end] = [at === 0 ? openStart : 0, at === content.childCount - 1 ? openEnd : 0];
    const held = wholeIn(new Slice(node.content, Math.max(0, start - 1), Math.max(0, end - 1)));
    return start + end === 0 ? [node, ...held] : held;
  });

/** The names of the blocks, the rows and the cells of a document, and the ids among them. */
const namesIn = (doc: Node): { known: Set<string>; taken: Set<unknown> } => {
  const [known, taken] = [new Set<string>(), new Set<unknown>()];
  doc.descendants((node) => {
    if (!node.isInline && nameOf(node) !== null) {
      known.add(keyOf(node));
      taken.add(node.attrs.id);
    }
    return !node.isTextblock;
  });
  return { known, taken };
};

/** Whether an edit puts in something that stood in the document before, which moves or changes. */
const putsBack = ({ steps }: Transform, known: ReadonlySet<string>): boolean =>
  steps.some((step) => step instanceof ReplaceStep && wholeIn(step.slice).some((node) => known.has(keyOf(node))));

/** An edit made as a suggestion, and where a place of the edited document is in it, unless blocks moved or were written anew. */
export interface Suggested {
  edit: Transform;
  placeOf?: (pos: number, side: -1 | 1) => number;
}

/**
 * Makes an edit a suggestion of its author: what it takes away stays and is said to go, and what it writes is said to
 * come. A block that moves or becomes another kind stays as it is, with what is proposed for it. What its author
 * proposed before changes at once. A block that the edit writes is named, so that a move can say what it comes after.
 */
export const proposed = (asked: Transform, { by, random }: { by: AuthoredSuggestion; random: Random }): Suggested => {
  const { before, steps, docs, doc } = asked;
  const { known, taken } = namesIn(before);
  const naming = namingIn(doc, random);
  const named = doc.copy(Fragment.from(doc.children.map((child) => identified(child, naming))));
  const elsewhere = elsewhereIn(before, named);
  const proposing: Proposing = { edit: new Transform(before), by, kept: [], isMoving: (node) => elsewhere.has(node.attrs.id) };
  const { edit } = proposing;
  if (putsBack(asked, known)) {
    pairProposed({ proposing, elsewhere, taken }, { was: before, now: named, pos: -1 });
    return { edit };
  }
  for (const [at, step] of steps.entries()) stepProposed(proposing, { step, was: docs[at] ?? before, now: docs[at + 1] ?? doc });
  return { edit, placeOf: (...place) => placeIn(proposing, place) };
};

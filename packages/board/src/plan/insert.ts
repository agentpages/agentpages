import type { BoardKind, BoardOp, BoardProperties, NewBoardElement } from "@agentpages/protocol";
import { EditRefused, freeId, type NewThing, shown } from "@agentpages/things";
import { type BoardScene, ELEMENTS, includingMembers, outermost } from "../document/scene.js";
import { heldOf } from "../elements/rules.js";
import type { BoardEnd } from "../elements/types.js";
import { growth } from "../geometry/words.js";
import type { PropertySet } from "./draft.js";
import { type BoardChecks, checkFile, properties } from "./properties.js";
import { named, required } from "./target.js";

type Insert = Extract<BoardOp, { op: "insert" }>;

interface Named extends NewThing {
  id: string;
  kind: BoardKind;
}

export interface BoardDraft extends BoardChecks {
  scene: BoardScene;
  random: () => number;
}

export const checking = (scene: BoardScene, files: Set<string>): BoardChecks => ({ files, kinds: new Map([...scene.elements].map(([id, element]) => [id, element.kind])) });

const reserve = (draft: BoardDraft, elements: NewBoardElement[]): void => {
  for (const { id, kind, holds } of elements) {
    if (id !== undefined) draft.kinds.set(id, kind);
    if (holds !== undefined) reserve(draft, holds);
  }
};

const fresh = ({ scene, random, kinds }: BoardDraft): (() => string) => {
  const taken = new Set([...scene.tree.things.keys(), ...kinds.keys()]);
  return () => {
    const id = freeId(taken, random);
    taken.add(id);
    return id;
  };
};

export const inserted = (draft: BoardDraft, op: Insert): Named[] => {
  reserve(draft, op.elements);
  const next = fresh(draft);
  const make = (element: NewBoardElement): Named => {
    const { id = next(), kind, holds = [], ...values } = element;
    if (values.at !== undefined && (op.at !== undefined || op.arrange !== undefined)) throw new EditRefused("at_twice", `${id}.at received ${shown(values.at)}. Give at on the element or at or arrange on the op, only once.`);
    return { id, kind, set: properties(draft, [{ kind }, { ...values, ...growth(element) }]), holds: holds.map(make) };
  };
  return op.elements.map(make);
};

export const copied = (draft: BoardDraft, ids: string[]): Named[] => {
  const { scene } = draft;
  const roots = outermost(scene, ids);
  const next = fresh(draft);
  const names = new Map(roots.flatMap((root) => includingMembers(scene, root)).map((id) => [id, next()]));
  const rebind = (end: BoardEnd): BoardEnd => "x" in end ? end : { element: names.get(end.element) ?? end.element };
  const copy = (old: string): Named => {
    const { kind } = required(scene, ["target", old]);
    const id = named(names, ["target", old]);
    const { from, to, ...rest } = heldOf(kind, named(scene.tree.things, ["target", old]).properties);
    const set = { ...rest, ...(from && { from: rebind(from) }), ...(to && { to: rebind(to) }) };
    if (set.file !== undefined) checkFile(draft, set.file);
    return { id, kind, set, holds: scene.childrenOf(old).map(copy) };
  };
  return roots.map(copy);
};

export const updated = (draft: BoardDraft, [ids, set]: [string[], BoardProperties]): PropertySet[] =>
  ids.map((id) => ({ op: "set", root: ELEMENTS, id, set: properties(draft, [required(draft.scene, ["target", id]), set]) }));

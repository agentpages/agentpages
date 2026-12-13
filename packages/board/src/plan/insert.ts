import type { BoardKind, BoardOp, BoardProperties, NewBoardElement } from "@agentpages/protocol";
import { EditRefused, freeId, type NewThing, shown, standingAt } from "@agentpages/things";
import { type BoardScene, ELEMENTS, includingMembers, outermost } from "../document/scene.js";
import { heldOf } from "../elements/rules.js";
import type { BoardEnd, BoardElement } from "../elements/types.js";
import { growth } from "../geometry/words.js";
import type { PropertySet } from "./draft.js";
import { type BoardChecks, checkFile, properties } from "./properties.js";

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
  const roots = new Set(outermost(scene, ids));
  const next = fresh(draft);
  const chosen = new Set([...roots].flatMap((root) => includingMembers(scene, root)));
  const entries = [...scene.elements.values()].filter(({ id }) => chosen.has(id));
  const names = new Map(entries.map(({ id }) => [id, next()]));
  const idOf = (old: string): string => names.get(old) ?? old;
  const rebind = (end: BoardEnd): BoardEnd => ("x" in end ? end : { element: idOf(end.element) });
  const copy = ({ id: old, kind }: BoardElement): Named => {
    const { from, to, ...rest } = heldOf(kind, standingAt(scene.tree, old).thing.properties);
    const set = { ...rest, ...(from && { from: rebind(from) }), ...(to && { to: rebind(to) }) };
    if (set.file !== undefined) checkFile(draft, set.file);
    const children = new Set(scene.childrenOf(old));
    return { id: idOf(old), kind, set, holds: entries.filter(({ id }) => children.has(id)).map(copy) };
  };
  return entries.filter(({ id }) => roots.has(id)).map(copy);
};

export const updated = (draft: BoardDraft, [ids, set]: [string[], BoardProperties]): PropertySet[] => {
  const selected = new Set(ids);
  return [...draft.scene.elements.values()]
    .filter(({ id }) => selected.has(id))
    .map((element) => ({ op: "set", root: ELEMENTS, id: element.id, set: properties(draft, [element, set]) }));
};

import { BoardAskSchema, type BoardEdited, type BoardOp, type BoardSpot } from "@agentpages/protocol";
import { applied, type EditBasis, EditRefused, type Planned, shown, type ThingOp, type ThingTarget } from "@agentpages/things";
import { ELEMENTS as root, type BoardScene, sceneOf } from "../document/scene.js";
import { checked } from "../document/validate.js";
import { findings } from "../findings/findings.js";
import { placed, unpacked } from "../layout/place.js";
import { lines } from "../text/lines.js";
import { type BoardDraft, checking, copied, inserted } from "./insert.js";
import { properties } from "./properties.js";
import { required, targets } from "./target.js";

const moveTo = (scene: BoardScene, { side, to }: Extract<BoardOp, { op: "move" }>): ThingTarget => {
  const id = "element" in to ? required(scene, ["to.element", to.element]).id : undefined;
  if (side === "start" || side === "end") return { side, in: id };
  if (id === undefined) throw new EditRefused("parent_unfit", `side received ${side}. For the board use start or end.`);
  return { side, of: id };
};

interface Call {
  basis: EditBasis;
  files: Set<string>;
  touched: Set<string>;
  ops: ThingOp[];
}

const apply = (call: Call, ops: ThingOp[]): void => {
  call.basis.entries = applied(call.basis, ops);
  call.ops.push(...ops);
};

const add = (call: Call, [draft, op]: [BoardDraft, Extract<BoardOp, { op: "insert" | "copy" }>]): ThingOp[] => {
  const parent = op.op === "insert" ? op.in : undefined;
  if (parent !== undefined) required(draft.scene, ["in", parent]);
  const things = op.op === "insert" ? inserted(draft, op) : copied(draft, targets(draft.scene, op.target));
  apply(call, [{ op: "insert", root, things, at: { side: "end", in: parent } }]);
  const scene = sceneOf(call.basis.entries);
  const ids = things.map(({ id }) => id);
  for (const id of scene.elements.keys()) {
    if (!draft.scene.elements.has(id)) call.touched.add(id);
  }
  return op.op === "insert" ? unpacked(scene, { ids, at: op.at, arrange: op.arrange }) : placed(scene, { ids, at: op.at });
};

const checkSpot = (scene: BoardScene, at: BoardSpot): void => {
  if ("beside" in at) required(scene, ["at.beside", at.beside]);
};

const change = (call: Call, op: BoardOp): ThingOp[] => {
  const scene = sceneOf(call.basis.entries);
  if ("at" in op) checkSpot(scene, op.at);
  const draft = { scene, basis: call.basis, ...checking(scene, call.files) };
  if (op.op === "insert" || op.op === "copy") return add(call, [draft, op]);
  const ids = targets(scene, op.target);
  ids.forEach((id) => { call.touched.add(id); });
  if (op.op === "place") return placed(scene, { ids, at: op.at, arrange: op.arrange });
  if (op.op === "set") return ids.map((id) => ({ op: "set", root, id, set: properties(draft, [required(scene, ["target", id]), op.set]) }));
  if (op.op === "move") return [{ op: "move", root, ids, at: moveTo(scene, op) }];
  return [{ op: "delete", root, ids, force: op.force, ifHash: typeof op.ifHash === "string" ? [op.ifHash] : op.ifHash }];
};

const fieldOf = (op: BoardOp): string => {
  if (op.op === "delete") return `ifHash received ${shown(op.ifHash)}`;
  if (op.op === "move") return `to received ${shown(op.to)}`;
  return op.op === "insert" ? "elements" : "target";
};

const step = (call: Call, [op, index, last]: [BoardOp, number, boolean]): void => {
  try {
    const ops = change(call, op);
    ops.forEach((write) => {
      if (write.op === "set" && write.id !== undefined) call.touched.add(write.id);
    });
    if (last && ops.every((write) => write.op === "set")) call.ops.push(...ops);
    else apply(call, ops);
  } catch (error) {
    if (error instanceof EditRefused) {
      error.refusal.opIndex = index;
      error.refusal.message = `ops[${String(index)}] ${op.op} ${fieldOf(op)}: ${error.message}`;
    }
    throw error;
  }
};

export const plan = (input: unknown, basis: EditBasis): Planned => {
  const { ops, files } = checked(BoardAskSchema, input);
  const call: Call = { basis: { ...basis }, files: new Set(files), ops: [], touched: new Set() };
  ops.forEach((op, index) => { step(call, [op, index, index === ops.length - 1]); });
  return {
    ops: call.ops,
    answer: (entries): BoardEdited => {
      const scene = sceneOf(entries);
      return { text: lines(scene, call.touched), notices: [], findings: findings(scene, call.touched) };
    },
  };
};

import { BoardAskSchema, type BoardEdited, type BoardOp, type BoardSpot, type LiveRefusal } from "@agentpages/protocol";
import { type EditBasis, EditRefused, type Planned, Refused, shown, type ThingOp, type ThingTarget, verdictOf } from "@agentpages/things";
import { type BoardScene, ELEMENTS as root, sceneOf } from "../document/scene.js";
import { checked } from "../document/validate.js";
import { findings } from "../findings/findings.js";
import { placed, shifted, unpacked } from "../layout/place.js";
import { lines } from "../text/lines.js";
import { BoardSketch } from "./draft.js";
import { type BoardDraft, checking, copied, inserted, updated } from "./insert.js";
import { mustMove, required, targets } from "./target.js";

type Adding = Extract<BoardOp, { op: "insert" | "copy" }>;

type Changing = Exclude<BoardOp, Adding>;

const moveTo = (scene: BoardScene, { side, to }: Extract<BoardOp, { op: "move" }>): ThingTarget => {
  const id = "element" in to ? required(scene, ["to.element", to.element]).id : undefined;
  if (side === "start" || side === "end") return { side, in: id };
  if (id === undefined) throw new EditRefused("parent_unfit", `side received ${side}. For the board use start or end.`);
  return { side, of: id };
};

interface Call {
  sketch: BoardSketch;
  files: Set<string>;
  touched: Set<string>;
  notices: string[];
}

const checkSpot = (scene: BoardScene, at: BoardSpot | undefined): void => {
  if (at !== undefined && "beside" in at) required(scene, ["at.beside", at.beside]);
};

const putNew = ({ sketch, touched }: Call, [draft, things, parent]: [BoardDraft, ReturnType<typeof inserted>, string | undefined]): string[] => {
  sketch.change({ op: "insert", root, things, at: { side: "end", in: parent } });
  for (const id of sketch.scene.elements.keys()) {
    if (!draft.scene.elements.has(id)) touched.add(id);
  }
  return things.map(({ id }) => id);
};

const addInserted = (call: Call, [draft, op]: [BoardDraft, Extract<BoardOp, { op: "insert" }>]): void => {
  checkSpot(draft.scene, op.at);
  if (op.in !== undefined) required(draft.scene, ["in", op.in]);
  const ids = putNew(call, [draft, inserted(draft, op), op.in]);
  call.sketch.write(unpacked(call.sketch.scene, { ids, at: op.at, arrange: op.arrange }));
};

const addCopied = (call: Call, [draft, op, ids]: [BoardDraft, Extract<BoardOp, { op: "copy" }>, string[]]): void => {
  checkSpot(draft.scene, op.at);
  const made = putNew(call, [draft, copied(draft, ids), undefined]);
  call.sketch.write(shifted(call.sketch.scene, { ids: made, at: op.at }));
};

const rearranged = (scene: BoardScene, [op, ids]: [Extract<Changing, { op: "move" | "delete" }>, string[]]): ThingOp =>
  op.op === "move"
    ? { op: op.op, root, ids, at: moveTo(scene, op) }
    : { op: op.op, root, ids, force: op.force, ifHash: typeof op.ifHash === "string" ? [op.ifHash] : op.ifHash };

const alter = (call: Call, [draft, op, ids]: [BoardDraft, Changing, string[]]): void => {
  const { scene } = draft;
  const { sketch, touched } = call;
  for (const id of ids) touched.add(id);
  if (op.op === "move" || op.op === "delete") {
    sketch.change(rearranged(scene, [op, ids]));
    return;
  }
  if (op.op === "place") {
    checkSpot(scene, op.at);
    mustMove(scene, ids);
  }
  const sets = op.op === "place" ? placed(scene, { ids, at: op.at, arrange: op.arrange }) : updated(draft, [ids, op.set]);
  for (const { id } of sets) touched.add(id);
  sketch.write(sets);
};

const change = (call: Call, [op, index]: [BoardOp, number]): void => {
  const { scene, random } = call.sketch;
  const draft = { scene, random, ...checking(scene, call.files) };
  if (op.op === "insert") {
    addInserted(call, [draft, op]);
    return;
  }
  const ids = targets(scene, op.target);
  if (ids.length === 0) call.notices.push(`ops[${String(index)}] ${op.op} did nothing: ${shown("where" in op.target ? op.target.where : [])} matches no element.`);
  else if (op.op === "copy") addCopied(call, [draft, op, ids]);
  else alter(call, [draft, op, ids]);
};

/** The field that a refusal is most likely about, with what it held. */
const fieldOf = (op: BoardOp, { code }: LiveRefusal): string => {
  if (op.op === "delete") return String(code).startsWith("guard") ? (op.ifHash === undefined ? "without ifHash" : `ifHash received ${shown(op.ifHash)}`) : "target";
  if (op.op === "move") return `to received ${shown(op.to)}`;
  return op.op === "insert" ? "elements" : "target";
};

const step = (call: Call, [op, index]: [BoardOp, number]): void => {
  const verdict = verdictOf(() => { change(call, [op, index]); });
  if (verdict.ok) return;
  const { refusal } = verdict;
  throw new Refused({ ...refusal, opIndex: index, message: `ops[${String(index)}] ${op.op} ${fieldOf(op, refusal)}: ${refusal.message}` });
};

export const plan = (input: unknown, basis: EditBasis): Planned => {
  const { ops, files } = checked(BoardAskSchema, input);
  const call: Call = { sketch: new BoardSketch(basis), files: new Set(files), touched: new Set(), notices: [] };
  ops.forEach((op, index) => { step(call, [op, index]); });
  return {
    ops: call.sketch.ops,
    answer: (entries): BoardEdited => {
      const scene = sceneOf(entries);
      return { text: lines(scene, call.touched), notices: call.notices, findings: findings(scene, call.touched) };
    },
  };
};

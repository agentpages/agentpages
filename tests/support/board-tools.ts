import { BOARD, type BoardAsk, BoardAskSchema, type BoardEdited, BoardLookSchema, type BoardOp, type LiveModel, type NewBoardElement, type Schema, validate } from "@agentpages/protocol";
import { attributeFault, type DocumentLayout, type Entries, entriesIn, heldIn, inRoot, type KindRule, liveThings, Refused, type ThingOp, thingsIn, written } from "@agentpages/things";
import { ADVERTISED, call, op, PAGE, pageOfType, type World, world } from "./store.ts";

const ELEMENTS = "elements";

const STICKY: KindRule = { holds: new Set(), fault: (write) => attributeFault({ names: ["text"], rules: { text: written(".{1,40}", "up to 40 characters") } }, write) };

const LAYOUT: DocumentLayout = { values: new Map(), things: new Map([[ELEMENTS, { kinds: new Map([["sticky", STICKY]]), most: 10 }]]) };

const told = <T>(schema: Schema<T>, asked: unknown): T => {
  const checked = validate(schema, asked);
  if (!checked.ok) throw new Error(JSON.stringify(checked.issues));
  return checked.value;
};

const linesIn = (entries: Entries): string[] => [...thingsIn(inRoot(entries, ELEMENTS)).values()].map(({ id, properties }) => `@${id} ${String(properties.get("text"))}`);

const addingOf = (opIndex: number, { id = "", text = "" }: NewBoardElement): ThingOp => {
  if (text === "") throw new Refused({ error: "InvalidParams", code: "attribute_missing", message: `ops.${opIndex}: ${id} says nothing.`, current: "@a one", opIndex });
  return { op: "insert", root: ELEMENTS, things: [{ id, kind: "sticky", set: { text } }], at: { side: "end" } };
};

const addingsIn = (one: BoardOp, opIndex: number): ThingOp[] => (one.op === "insert" ? one.elements.map((element) => addingOf(opIndex, element)) : []);

const answerTo = ({ files }: BoardAsk) => (after: Entries): BoardEdited => ({ text: linesIn(after).join("\n"), notices: files, findings: { shown: [], more: 0 } });

/** A model of boards on which there are only notes. It answers an edit with the files it was told of. */
const { model: NOTES }: { model: LiveModel } = liveThings(LAYOUT, {
  plan: (asked) => {
    const ask = told(BoardAskSchema, asked);
    return { ops: ask.ops.flatMap(addingsIn), answer: answerTo(ask) };
  },
  read: (entries, asked) => {
    const view = told(BoardLookSchema, asked);
    const was = view.kind === "since" ? linesIn(entriesIn(heldIn(view.was), [ELEMENTS])) : [];
    return { text: linesIn(entries).filter((line) => !was.includes(line)).join("\n") };
  },
});

/** A Store that has the model of boards. */
export const boardWorld = (): World =>
  world({ ports: { models: new Map([[BOARD, NOTES]]) }, config: { capability: { ...ADVERTISED, state: { maxDocumentBytes: 1024, maxUpdateBytes: 1000, maxLiveBytes: 10_000, maxOpsPerCommit: 10, liveChanges: true, models: [BOARD] } } } });

/** The same, with `PAGE` a board. */
export const newBoard = async (): Promise<World> => {
  const target = boardWorld();
  const [type, page] = pageOfType({ [BOARD]: { live: BOARD } });
  if (type !== undefined) await call(target, type);
  if (page !== undefined) await call(target, page);
  return target;
};

/** Notes that say these words, each under an id. */
export const noting = (opNumber: number, notes: Record<string, string>): [string, unknown] => {
  const elements = Object.entries(notes).map(([id, text]) => ({ id, kind: "sticky", text }));
  return ["board_edit", { opId: op(opNumber), pageId: PAGE, ops: [{ op: "insert", elements }] }];
};

export const looking = (view: object): [string, unknown] => ["board_read", { pageId: PAGE, view }];

import type { Fault, Follower, Outcome, State } from "@agentpages/client";
import { type Block, blocksOf, createDocSession, type DocLimits, type DocPorts, type DocSession, type DocStatus, schema } from "@agentpages/doc";
import { type Commit, type Document, type ErrorName, failure, type Op } from "@agentpages/protocol";
import { redo, undo } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { TextSelection, type Transaction } from "prosemirror-state";
import { counter, type ManualTimers, manualTimers } from "./bridge.ts";
import { before, paragraph } from "./doc.ts";
import { gate, settle } from "./host.ts";
import { uuid } from "./store.ts";

export const SAVE_MS = 300;

export const A: Block = paragraph("a", [null, "a1"]);

export const B: Block = paragraph("b", [null, "a2"]);

const LIMITS: DocLimits = { maxDocumentBytes: 1000, maxOpsPerCommit: 100, maxTreeDepth: 2, liveChanges: true, maxUpdateBytes: 256, maxLiveBytes: 4096, models: [], maxRequestBytes: 1_000_000 };

export const C: Block = paragraph("c", ["b", "a1"]);

export const D: Block = paragraph("d", ["b", "a2"]);

/** A block that says something else. */
export const saying = ({ id, data }: Block, text: string): Block => ({ id, data: { ...data, content: [{ text }] } });

interface Sent {
  ops: Op[];
  answer: (outcome: Outcome<Commit>) => void;
}

/** The Store a session under test talks to: it says only what the test tells it to. */
export interface Bench {
  session: DocSession;
  timers: ManualTimers;
  /** The ops of every commit the session sent. */
  sent: Sent[];
  /** What follows now, and how often something began to and stopped. */
  follower: () => Follower;
  follows: { begun: number; ended: number };
  /** The Store's blocks, as the test has them change. */
  store: Map<string, Document>;
  status: () => DocStatus;
}

const refuse = (): never => {
  throw new Error("A session reads only by following.");
};

const scriptedState = (): Pick<Bench, "sent" | "follower" | "follows"> & { state: State } => {
  const sent: Sent[] = [];
  const followers: Follower[] = [];
  const follows = { begun: 0, ended: 0 };
  const commit: State["commit"] = ({ ops }) => {
    const { promise, open } = gate<Outcome<Commit>>();
    sent.push({ ops, answer: open });
    return promise;
  };
  const follow: State["follow"] = ({ scope, collections }, to) => {
    if (`${scope}/${collections.join()}` !== "page/blocks") throw new Error("A document is the blocks of a page.");
    followers.push(to);
    follows.begun += 1;
    return () => {
      follows.ended += 1;
    };
  };
  const follower = (): Follower => followers.at(-1) ?? refuse();
  return { state: { get: refuse, list: refuse, watchUnsent: refuse, live: refuse, commit, follow }, sent, follower, follows };
};

type Make = (ports: Omit<DocPorts, "plugins">) => DocSession;

/** A session made some way, that has read nothing yet. */
export const openedBy = (make: Make, limits: Partial<DocLimits> = {}): Bench => {
  const { state, ...scripted } = scriptedState();
  const timers = manualTimers();
  const session = make({ state, limits: { ...LIMITS, ...limits }, timers, ids: counter("new-"), random: () => 0.5 });
  const seen: DocStatus[] = [];
  session.watch((_editor, status) => {
    seen.push(status);
  });
  return { session, timers, ...scripted, store: new Map(), status: () => seen.at(-1) ?? refuse() };
};

/** A session that has read nothing yet. */
export const opened = (limits: Partial<DocLimits> = {}, plugins: DocPorts["plugins"] = []): Bench =>
  openedBy((ports) => createDocSession({ ...ports, plugins }), limits);

const documentOf = ({ id, data }: Block, revision: number): Document => ({
  collection: "blocks",
  id,
  data,
  revision,
  updatedAt: "2026-01-01T00:00:00.000Z",
  updatedBy: { kind: "agent" },
});

const commitOf = (changes: Commit["changes"]): Commit => ({ seq: 1, opId: uuid(1), at: "2026-01-01T00:00:00.000Z", by: { kind: "agent" }, changes });

/** A block to put, or the id of one to delete. */
export type Written = Block | string;

const changeOf = ({ store }: Bench, written: Written): Commit["changes"][number] => {
  const id = typeof written === "string" ? written : written.id;
  const revision = (store.get(id)?.revision ?? 0) + 1;
  return { collection: "blocks", id, revision, document: typeof written === "string" ? null : documentOf(written, revision) };
};

const keep = ({ store }: Bench, { id, document }: Commit["changes"][number]): void => {
  if (document === null) store.delete(id);
  else store.set(id, document);
};

/** A commit of the Store's, which the session is told of. */
export const write = (bench: Bench, ...written: Written[]): void => {
  tell(bench, { written, isOwn: false });
};

const tell = (bench: Bench, { written, isOwn }: { written: Written[]; isOwn: boolean }): void => {
  const changes = written.map((one) => changeOf(bench, one));
  changes.forEach((change) => {
    keep(bench, change);
  });
  bench.follower().apply(commitOf(changes), isOwn);
};

/** Changes the Store without telling the session. */
export const writeUnseen = (bench: Bench, ...written: Written[]): void => {
  written.forEach((one) => {
    keep(bench, changeOf(bench, one));
  });
};

/** Lists the Store's blocks for the session, which then is current. */
export const list = (bench: Bench): void => {
  bench.follower().reset([...bench.store.values()]);
  bench.follower().current(true);
};

/** Lets a session read a page that has these blocks. */
export const read = (bench: Bench, blocks: Block[]): Bench => {
  writeUnseen(bench, ...blocks);
  list(bench);
  bench.timers.advance(SAVE_MS);
  return bench;
};

/** A session of a page that has these blocks. */
export const reading = (blocks: Block[], limits: Partial<DocLimits> = {}): Bench => read(opened(limits), blocks);

const writtenBy = (op: Op): Written => {
  if (op.op !== "put") return op.id;
  const { parent, index } = op.data;
  return { id: op.id, data: { ...op.data, parent: typeof parent === "string" ? parent : null, index: String(index) } };
};

const last = ({ sent }: Bench): Sent => sent.at(-1) ?? refuse();

/** Tells the session of its last commit, and of the blocks the Store deleted along with it. */
export const land = (bench: Bench, ...cascade: string[]): void => {
  tell(bench, { written: [...last(bench).ops.map(writtenBy), ...cascade], isOwn: true });
};

/** Answers the last commit. */
const answer = async (bench: Bench, outcome: Outcome<Commit>): Promise<void> => {
  last(bench).answer(outcome);
  await settle();
};

/** Takes the last commit, which gave blocks these revisions. */
export const accept = (bench: Bench, revisions: Record<string, number> = {}): Promise<void> => {
  const changes = Object.entries(revisions).map(([id, revision]) => ({ collection: "blocks", id, revision, document: null }));
  return answer(bench, { ok: true, value: commitOf(changes) });
};

export const fail = (bench: Bench, fault: Fault): Promise<void> => answer(bench, { ok: false, fault });

export const failWith = (bench: Bench, error: Exclude<ErrorName, "RateLimited">): Promise<void> =>
  fail(bench, { kind: "failure", failure: failure({ error, message: "", requestId: "r" }) });

/** Waits until the session saves, and returns what it sends: `put a@1 the text` or `delete a@1`. */
export const saving = ({ sent, timers }: Bench): string[] => {
  const was = sent.length;
  timers.advance(SAVE_MS);
  return sent.slice(was).flatMap(({ ops }) => ops.map(opName));
};

const said = (data: Record<string, unknown>): string => JSON.stringify(data.content ?? data.text ?? "").replaceAll(/[^a-zA-Z0-9! ]|text/gu, "");

const opName = (op: Op): string => `${op.op} ${op.id}@${String("ifRevision" in op ? op.ifRevision : undefined)}${op.op === "put" ? ` ${said(op.data)}` : ""}`;

/** Saves and lets the Store take it, until nothing is left. Returns what each commit had. */
export const commits = async (bench: Bench): Promise<string[][]> => {
  const names = saving(bench);
  if (names.length === 0) return [];
  land(bench);
  await accept(bench);
  return [names, ...(await commits(bench))];
};

/** Saves everything, and returns what was sent. */
export const saved = async (bench: Bench): Promise<string[]> => (await commits(bench)).flat();

/** The blocks of the editor, each with its text, under its parent: `a: text`, `  b: text`. */
export const shown = ({ session }: Pick<Bench, "session">): string[] =>
  session.editor().doc.children.map(({ attrs, textContent }) => `${"  ".repeat(Number(attrs.depth))}${String(attrs.id)}: ${textContent}`);

export const blockIn = ({ session }: Bench, id: string): Block | undefined => blocksOf(session.editor().doc).find((block) => block.id === id);

const placeOf = (doc: Node, id: string): number => before(doc, doc.children.findIndex(({ attrs }) => attrs.id === id));

interface At {
  tr: Transaction;
  pos: number;
  node: Node;
}

/** Makes an edit of the block `id`. */
export const editBlock = ([{ session }, id]: [Pick<Bench, "session">, string], change: (at: At) => unknown): void => {
  const { tr, doc } = session.editor();
  const pos = placeOf(doc, id);
  change({ tr, pos, node: doc.child(doc.resolve(pos).index()) });
  session.dispatch(tr);
};

/** Types at the end of a block and leaves the cursor there. */
export const typeIn = (bench: Pick<Bench, "session">, [id, text]: [string, string]): void => {
  editBlock([bench, id], ({ tr, pos, node }) => {
    const end = pos + 1 + node.content.size;
    tr.insert(end, schema.text(text)).setSelection(TextSelection.create(tr.doc, end + text.length));
  });
};

/** Types `!` at the end of each of these blocks. */
export const typeInAll = (bench: Bench, ids: string[]): void => {
  ids.forEach((id) => {
    typeIn(bench, [id, "!"]);
  });
};

/** A session of a page with the block `a`, in which a person types on while what they typed is being saved. */
export const typingOn = (): Bench => {
  const bench = reading([A]);
  typeIn(bench, ["a", "1"]);
  saving(bench);
  typeIn(bench, ["a", "2"]);
  return bench;
};

export const removeBlock = (bench: Bench, id: string): void => {
  editBlock([bench, id], ({ tr, pos, node }) => tr.delete(pos, pos + node.nodeSize));
};

export const setDepth = (bench: Bench, [id, depth]: [string, number]): void => {
  editBlock([bench, id], ({ tr, pos }) => tr.setNodeAttribute(pos, "depth", depth));
};

/** Pastes paragraphs after a block. */
export const pasteAfter = (bench: Bench, [id, ...texts]: [string, ...string[]]): void => {
  editBlock([bench, id], ({ tr, pos, node }) =>
    tr.insert(pos + node.nodeSize, texts.map((text) => schema.node("paragraph", null, schema.text(text)))));
};

/** Undoes the last edit of the person's. */
export const undone = ({ session }: Pick<Bench, "session">): void => {
  undo(session.editor(), (transaction) => {
    session.dispatch(transaction);
  });
};

export const redone = ({ session }: Pick<Bench, "session">): void => {
  redo(session.editor(), (transaction) => {
    session.dispatch(transaction);
  });
};

/** The cursor, as the id of its block and the place in it. */
export const cursor = ({ session }: Bench): string => {
  const { $head } = session.editor().selection;
  return `${String($head.node(1).attrs.id)}@${String($head.parentOffset)}`;
};

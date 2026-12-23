import { blocksIn, schema } from "@agentpages/prose";
import { type DocOp, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { readByAgent } from "./doc-company.ts";
import { type Said, saidIn, threadsIn } from "./ledger.ts";
import { actingAsAgent, type BlockRead, blocksRead } from "./play-agent.ts";
import { below, faultsOf, note, type Play, type Turns, typedIn } from "./play.ts";
import type { Desk, May } from "./review-acts.ts";
import { call, inTurn, op, PAGE, resultOf } from "./store.ts";

/** The document of the Store. */
const keptDoc = async ({ doc }: Play): Promise<Node> => {
  const body = await doc.stored();
  return schema.node("doc", null, body === undefined ? [] : blocksIn(body));
};

/** Writes down what an agent does in the Store. */
const watchedAgent =
  ({ ledger }: Desk, [act, may]: [(play: Play) => Promise<void>, May]) =>
  async (play: Play): Promise<void> => {
    const before = saidIn(await keptDoc(play));
    await act(play);
    ledger.record({ by: "agent", before, after: saidIn(await keptDoc(play)), ...may });
  };

/** Begins a thread, and writes down the words that the Store put it on. */
const begin = async (play: Play, { desk, anchor }: { desk: Desk; anchor: unknown }): Promise<void> => {
  const opId = op(9000 + desk.threads.size);
  const before = new Map(saidIn(await keptDoc(play)).map(({ name, covers }) => [name, covers]));
  const answer = await call(play.doc.target, ["comments_start", { opId, pageId: PAGE, body: "?", anchor }]);
  if (answer.kind !== "result") return;
  desk.threads.add(opId);
  const after = saidIn(await keptDoc(play)).map(({ name, covers }) => ({ name, covers: new Set([...covers].filter((cover) => cover === `comment ${opId}`)) }));
  desk.ledger.record({ by: "agent", before: after.map(({ name, covers }) => ({ name, covers: before.has(name) ? new Set() : covers })), after, comments: true });
};

/** Begins the threads that people chose the words of, once those are saved. */
const beginChosen = async (desk: Desk, play: Play): Promise<void> => {
  await inTurn(desk.chosen.splice(0), ({ anchor }) => begin(play, { desk, anchor }));
};

const commentAsAgent = (desk: Desk) => async (play: Play): Promise<void> => {
  const blocks = blocksRead(await readByAgent(play.doc));
  const block = blocks[below(play.random, blocks.length)];
  if (block === undefined) return;
  const at = below(play.random, block.words.length);
  const [row, col] = [1 + below(play.random, 3), 1 + below(play.random, 3)];
  const anchors = [{ find: block.words[at] ?? "?", within: block.id }, block.isTable ? { blocks: [block.id], row, col } : { blocks: [block.id] }];
  await begin(play, { desk, anchor: anchors[below(play.random, anchors.length)] });
};

const decideAsAgent = async (play: Play): Promise<void> => {
  const before = await readByAgent(play.doc);
  const open = [...before.matchAll(/(?:s="|(?:ins|del|set|move)=)([a-z0-9]{5})/gu)].map(([, s = ""]) => s);
  const ops = [{ op: play.random() < 0.5 ? "accept" : "reject", suggestion: play.random() < 0.2 ? "all" : (open[below(play.random, open.length)] ?? "none") }];
  play.commits += 1;
  await call(play.doc.target, ["doc_edit", { opId: op(8000 + play.commits), pageId: PAGE, ops }]);
  note(play, [new Set(typedIn(before)), new Set(typedIn(await readByAgent(play.doc)))]);
};

/** What an agent does of some ops: it does them, or suggests them. It lets threads go, or is refused. */
const editAsAgent = (desk: Desk, opsOf: (play: Play, blocks: BlockRead[]) => DocOp[]) => async (play: Play): Promise<void> => {
  const suggest = play.random() < 0.5;
  const detach = play.random() < 0.5 ? [...desk.threads] : [];
  const edit = (ops: DocOp[]): DocOp[] => ops.map((one) => (one.op === "replace" || one.op === "delete" ? { ...one, detach } : one));
  await watchedAgent(desk, [actingAsAgent({ takes: true, opsOf: (...asked) => edit(opsOf(...asked)), ...(suggest ? { suggest } : {}) }), { suggestions: suggest }])(play);
};

/** What an agent does while it reviews: edits, as they are or as suggestions, comments and decisions. */
export const reviewingAgent = (desk: Desk, { edits, commits }: { edits: readonly ((play: Play, blocks: BlockRead[]) => DocOp[])[]; commits: Turns["agent"] }): Turns["agent"] => [
  ...edits.map((opsOf) => editAsAgent(desk, opsOf)),
  commentAsAgent(desk),
  commentAsAgent(desk),
  watchedAgent(desk, [decideAsAgent, { suggestions: true }]),
  ...commits.map((commit) => watchedAgent(desk, [commit, { earlier: true }])),
];

/** A turn of a play in which people chose words to comment on before. */
export const afterComments = (desk: Desk, turn: (play: Play) => Promise<void>) => async (play: Play): Promise<void> => {
  await beginChosen(desk, play);
  await turn(play);
};

/** The letters and footnotes that stand once but for copies that a suggestion proposes, which strikes them where they were: whatever is decided, one stays. */
const rewrittenIn = (doc: Node): Set<string> => {
  const said = saidIn(doc).filter(({ block }) => block !== undefined);
  const isStruck = ({ name, cover }: { name: string; cover: string }): boolean => said.some((other) => other.name === name && other.covers.has(cover.replace("ins ", "del ")));
  const isCopy = ({ name, covers }: Said): boolean => [...covers].some((cover) => cover.startsWith("ins ") && isStruck({ name, cover }));
  const kept = said.filter((one) => !isCopy(one)).map(({ name }) => name);
  return new Set(kept.filter((name) => kept.indexOf(name) === kept.lastIndexOf(name)).map((name) => name.replace("^", "")));
};

/** What went wrong with the threads and the suggestions of a play: what is said of words it should not be, threads that are not listed as they are, and words that stand twice though no suggestion writes them anew. */
export const reviewFaultsOf = async (play: Play, { ledger, threads }: Desk): Promise<{ doubled: string[]; wrong: string[]; unlisted: string[] }> => {
  const kept = await keptDoc(play);
  const docs = [kept, ...play.doc.people.map(({ opened }) => opened.view.state.doc)];
  const listed = resultOf(TOOL_SCHEMAS.comments_list.result, await call(play.doc.target, ["comments_list", { pageId: PAGE }])).threads;
  const [there, rewritten, { doubled }] = [threadsIn(kept), rewrittenIn(kept), await faultsOf(play)];
  const unlisted = listed.filter((thread) => thread.quote === undefined || (thread.words !== undefined) !== there.has(thread.id)).map(({ id }) => id);
  return { doubled: doubled.filter((name) => !rewritten.has(name)), wrong: [...new Set(docs.flatMap((doc) => ledger.faultsIn(doc)))], unlisted: [...unlisted, ...[...threads].filter((id) => !listed.some((thread) => thread.id === id))] };
};

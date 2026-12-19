import type { DocOp } from "@agentpages/protocol";
import { asAgent, readByAgent } from "./doc-company.ts";
import { docEdit, inTab } from "./documents.ts";
import { isObject } from "./json.ts";
import { atomsIn, below, newWord, note, type Play, typedIn, wordsIn } from "./play.ts";
import { call, committed, PAGE } from "./store.ts";

/** What an agent may do, with words nobody wrote yet. */
export const editsOf = (play: Play, read: BlockRead[]): DocOp[] => {
  const blocks = [read[below(play.random, read.length)]?.id ?? "none"];
  const [word, more] = [newWord(play).join(""), newWord(play).join("")];
  const target = { blocks };
  return [
    { op: "insert", at: { root: true }, side: "end", content: { markdown: `- ${word}\n- ${more}` } },
    { op: "replace", target, content: { text: `${word} and ${more}` }, force: true },
    { op: "replace", target, content: { markdown: `## ${word}\n\n**${more}**` }, force: true },
    { op: "insert", at: target, side: "after", content: { markdown: `> ${word}\n\n${more}` } },
    { op: "delete", target, force: true },
  ];
};

/** A block that an agent reads: its id, its words, and whether it is a table. */
export interface BlockRead {
  id: string;
  isTable: boolean;
  words: string[];
  /** The days that its chips say. What is written in code is no chip. */
  days: string[];
}

const daysIn = (words: string): string[] => (words.trimStart().startsWith("```") ? [] : [...words.matchAll(/:date\[([\d-]+)\]/gu)].map(([, day = ""]) => day));

export const blocksRead = (text: string): BlockRead[] =>
  text.split(/^@/mu).flatMap((block) => {
    const [, id = "", words = ""] = /^(\w+) [0-9a-f]{8}[^\n]*\n(.*)/su.exec(block) ?? [];
    return id === "" || id === "root" ? [] : [{ id, words: wordsIn(words), days: daysIn(words), isTable: words.startsWith("|") }];
  });

/** What an agent may do to the blocks it reads, and whether that may take words away. */
interface Work {
  takes: boolean;
  /** Whether it only suggests it, which takes nothing away. */
  suggest?: boolean;
  opsOf: (play: Play, read: BlockRead[]) => DocOp[];
}

/** An agent does one of some edits of what it reads, once all that was sent has arrived. What it offers to write and does not is as gone as what it takes away, and the number of a footnote goes with its note. */
export const actingAsAgent = ({ takes, suggest = false, opsOf }: Work) => async (play: Play): Promise<void> => {
  await play.doc.pass(0);
  const before = await readByAgent(play.doc, play.tab);
  const earlier = new Set(play.typed);
  const ops = opsOf(play, blocksRead(before));
  const [tool, edit] = inTab(play.tab, docEdit(5000 + play.typed.size, ops[below(play.random, ops.length)]));
  await asAgent(play.doc, [tool, suggest ? { ...edit, suggest } : edit]);
  const offered = [...play.typed].filter((letter) => !earlier.has(letter));
  const after = await readByAgent(play.doc, play.tab);
  atomsIn(after).forEach((atom) => { play.typed.add(atom); });
  note(play, [new Set([...(takes ? typedIn(before) : atomsIn(before)), ...offered]), new Set(typedIn(after))]);
};

export const actAsAgent = actingAsAgent({ takes: true, opsOf: editsOf });

/** An agent adds a block before all others, or after them. */
export const addAsAgent = async (play: Play): Promise<void> => {
  const side = play.random() < 0.5 ? "start" : "end";
  await asAgent(play.doc, docEdit(5000 + play.typed.size, { op: "insert", at: { root: true }, side, content: { text: newWord(play).join("") } }));
};

const bodyOf = ({ tab }: Play): { collection: string; id: string } => ({ collection: "body", id: tab });

/** The revisions of the document, newest first. */
export const revisionsOf = async (play: Play): Promise<{ revision: number; deleted: boolean }[]> => {
  const answer = await call(play.doc.target, ["state_history", { pageId: PAGE, scope: "page", ...bodyOf(play) }]);
  return answer.kind === "result" && isObject(answer.result) && Array.isArray(answer.result.revisions) ? answer.result.revisions.filter(isRevision) : [];
};

const isRevision = (value: unknown): value is { revision: number; deleted: boolean } => isObject(value) && typeof value.revision === "number" && typeof value.deleted === "boolean";

/** An agent commits an op, once all that was sent has arrived. What the Store had and has no more is gone. */
const commitAsAgent = async (play: Play, op: Record<string, unknown>): Promise<void> => {
  await play.doc.pass(0);
  const before = new Set(typedIn(await readByAgent(play.doc, play.tab)));
  play.commits += 1;
  await call(play.doc.target, committed(7000 + play.commits, [{ ...op, ...bodyOf(play) }]));
  note(play, [before, new Set(typedIn(await readByAgent(play.doc, play.tab)))]);
};

export const deleteDoc = (play: Play): Promise<void> => commitAsAgent(play, { op: "delete" });

/** An agent restores the document as an earlier revision left it. What that revision lacked is gone. */
export const restoreDoc = async (play: Play): Promise<void> => {
  const [now, ...earlier] = await revisionsOf(play);
  const kept = earlier.filter(({ deleted }) => !deleted);
  const back = kept[below(play.random, kept.length)];
  if (now !== undefined && back !== undefined) await commitAsAgent(play, { op: "restore", revision: back.revision, ifRevision: now.revision });
};

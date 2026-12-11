import { proseModel } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import { describe, expect, it } from "vitest";
import { seeded } from "./support/doc-company.ts";
import { type Kept, readText, save, worked, writtenAs } from "./support/prose-live.ts";

type Random = () => number;

const START = `| h1 | h2 | h3 |
|---|---|---|
| a1 | a2 | a3 |
| b1 | b2 | b3 |
| c1 | c2 | c3 |`;

const shapeOf = (text: string): { id: string; rows: number; cols: number } => {
  const id = /^@(\w+) /mu.exec(text.split("\n").slice(1).join("\n"))?.[1] ?? "";
  const lines = text.split("\n").filter((line) => line.startsWith("|"));
  return { id, rows: lines.length - 1, cols: (lines[1] ?? "").split("|").length - 2 };
};

const pick = (random: Random, count: number): number => 1 + Math.floor(random() * count);

/** One thing a person does to the table, with a word of their own in it. */
const opFor = (random: Random, { text, word }: { text: string; word: string }): DocOp | undefined => {
  const { id, rows, cols } = shapeOf(text);
  if (id === "" || rows === 0) return undefined;
  const [row, col] = [pick(random, rows), pick(random, cols)];
  const side = random() < 0.5 ? "before" : "after";
  const ops: DocOp[] = [
    { op: "replace", target: { blocks: [id], row, col }, content: { text: word }, force: true },
    { op: "insert", at: { blocks: [id], row, col }, side: "end", content: { text: ` ${word}` } },
    { op: "insert", at: { blocks: [id], row }, side, content: { markdown: `| ${word} |` } },
    { op: "insert", at: { blocks: [id], col }, side, content: { markdown: word } },
    { op: "delete", target: { blocks: [id], row }, force: true },
    { op: "delete", target: { blocks: [id], col }, force: true },
    { op: "set", target: { blocks: [id], row, col }, colspan: Math.min(2, cols - col + 1), rowspan: Math.min(2, rows - row + 1) },
    { op: "set", target: { blocks: [id], row, col }, colspan: 1, rowspan: 1 },
    { op: "set", target: { blocks: [id], col }, color: "green", align: "center" },
  ];
  return ops[Math.floor(random() * ops.length)];
};

const fork = (document: Kept, session: string): Kept => ({ session, parts: [...document.parts] });

const WORD = /\b[a-z]+\d+z?\b/gu;

const wordsIn = (text: string): string[] => text.match(WORD) ?? [];

/** A person makes some edits in their copy, and returns what they sent. */
const editsOf = (random: Random, { copy, name }: { copy: Kept; name: string }): Uint8Array[] => {
  const sent: Uint8Array[] = [];
  const count = 1 + Math.floor(random() * 3);
  for (let at = 0; at < count; at += 1) {
    const op = opFor(random, { text: readText(copy), word: `${name}${String(at)}z` });
    const made = op === undefined ? undefined : proseModel.edit(copy, [op]);
    if (made?.ok === true) sent.push(...save(copy, made.value.change));
  }
  return sent;
};

/** Two people edit one table at once. What is lost: a word that each kept, or that one of them wrote and kept. */
const run = (seed: number): { lost: string[]; doubled: string[]; text: string } => {
  const random = seeded(seed);
  const store = writtenAs(START);
  const people = ["p", "q"].map((name) => ({ name, copy: fork(store, `${name}-${String(seed)}`) }));
  const sent = people.map((person) => editsOf(random, person));
  const [first = [], second = []] = people.map(({ copy }) => new Set(wordsIn(readText(copy))));
  for (const update of sent.flat()) save(store, worked(proseModel.merge(store, update)));
  const text = readText(store);
  const words = wordsIn(text);
  const kept = [...new Set([...first, ...second])].filter((word) => /^[pq]/u.test(word) || (first.has(word) && second.has(word)));
  return { lost: kept.filter((word) => !words.includes(word)), doubled: words.filter((word, at) => words.indexOf(word) !== at), text };
};

const widthsOf = (text: string): Set<number> =>
  new Set(text.split("\n").filter((line) => line.startsWith("|")).map((line) => line.replaceAll(String.raw`\|`, "").split("|").length));

describe("tables that two people change at once", () => {
  const runs = Array.from({ length: 400 }, (_, seed) => ({ seed, ...run(seed) }));

  it("[DOC-56] lose no word", () => {
    expect(runs.filter(({ lost }) => lost.length > 0)).toStrictEqual([]);
  });

  it("[DOC-56] leave every row as wide as the others", () => {
    expect(runs.filter(({ text }) => widthsOf(text).size > 1)).toStrictEqual([]);
  });
});

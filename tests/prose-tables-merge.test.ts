import { blocksIn, proseModel, schema, spansOf, stepsWritten, TEXT } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import { Transform } from "prosemirror-transform";
import { describe, expect, test } from "vitest";
import * as Y from "yjs";
import { writeEdit } from "./support/body.ts";
import { seeded } from "./support/doc-company.ts";
import { once } from "./support/once.ts";
import { seedsOf } from "./support/play.ts";
import { bullet, cell, END, partsPut, rowPart, TABLE } from "./support/table-parts.ts";
import { byEditor, clientIn, docFrom, doneBy, editedIn, editing, kept, type Kept, mergedInto, readText, save, worked, writtenAs, merging } from "./support/prose-live.ts";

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

const WORD = /[a-z]\d+z?/gu;

/** The words of a document, and none of the ids and hashes it is read with. */
const wordsIn = (text: string): string[] => text.replaceAll(/^@.*$/gmu, "").match(WORD) ?? [];

/** A person makes some edits in their copy, and returns what they sent. */
const editsOf = (random: Random, { copy, name }: { copy: Kept; name: string }): Uint8Array[] => {
  const sent: Uint8Array[] = [];
  const count = 1 + Math.floor(random() * 3);
  for (let at = 0; at < count; at += 1) {
    const op = opFor(random, { text: readText(copy), word: `${name}${String(at)}z` });
    const made = op === undefined ? undefined : proseModel.edit(copy, editing([op]));
    if (made?.ok === true) sent.push(...save(copy, made.value.change));
  }
  return sent;
};

/** Two people edit one table at once, each in an editor of their own. What is lost: a word that each kept, or that one of them wrote and kept. */
const run = (seed: number): { lost: string[]; doubled: string[]; text: string } => {
  const random = seeded(seed);
  const store = writtenAs(START);
  const people = ["p", "q"].map((name) => ({ name, copy: fork(store, `${name}-${String(seed)}`) }));
  const sent = people.map((person, at) => editsOf(random, person).map((update) => byEditor(update, [clientIn(person.copy, store), at + 1])));
  const [first = new Set<string>(), second = new Set<string>()] = people.map(({ copy }) => new Set(wordsIn(readText(copy))));
  for (const update of sent.flat()) save(store, worked(merging(store, update)));
  const text = readText(store);
  const words = wordsIn(text);
  const stay = [...new Set([...first, ...second])].filter((word) => /^[pq]/u.test(word) || (first.has(word) && second.has(word)));
  return { lost: stay.filter((word) => !words.includes(word)), doubled: words.filter((word, at) => words.indexOf(word) !== at), text };
};

const widthsOf = (text: string): Set<number> =>
  new Set(text.split("\n").filter((line) => line.startsWith("|")).map((line) => line.replaceAll(String.raw`\|`, "").split("|").length));

describe.each([0, 100, 200, 300])("tables that two people change at once, from play %i on", (first) => {
  const runs = once(() => seedsOf(Array.from({ length: 100 }, (_, at) => first + at)).map((seed) => Object.assign(run(seed), { seed })));

  test("[DOC-56] [PROSE-25] lose no word", () => {
    expect(runs().filter(({ lost }) => lost.length > 0)).toStrictEqual([]);
  });

  test("[PROSE-25] leave every row as wide as the others", () => {
    expect(runs().filter(({ text }) => widthsOf(text).size > 1)).toStrictEqual([]);
  });
});

const line = (count: number, word: string): string => `| ${Array.from({ length: count }, () => word).join(" | ")} |`;

const idOf = (document: Kept): string => shapeOf(readText(document)).id;

/** What a person sends from an editor of their own, who does something to their copy of a document. */
const editedBy = (store: Kept, { client, op }: { client: number; op: DocOp }): Uint8Array[] => {
  const copy = fork(store, `person-${String(client)}`);
  const sent = save(copy, worked(proseModel.edit(copy, editing([op]))).change);
  return sent.map((update) => byEditor(update, [clientIn(copy, store), client]));
};

/** Two people edit their copies of one document, and the Store merges what both did. */
const both = (first: DocOp, second: DocOp): string => {
  const store = writtenAs(START);
  const sent = [first, second].flatMap((op, at) => editedBy(store, { client: at + 1, op }));
  for (const update of sent) save(store, worked(merging(store, update)));
  return readText(store).split("\n").slice(2).join("\n");
};

const table = (): string => idOf(writtenAs(START));

describe("what the Store makes of tables that two people changed", () => {
  test("[PROSE-25] a row that one adds gets a cell in the column that the other adds", () => {
    const id = table();
    expect(both({ op: "insert", at: { blocks: [id], row: 2 }, side: "after", content: { markdown: "| r1 | r2 | r3 |" } }, { op: "insert", at: { blocks: [id], col: 1 }, side: "after", content: { markdown: "n0\nn1\nn2\nn3" } })).toBe(
      "| h1 | n0 | h2 | h3 |\n|---|---|---|---|\n| a1 | n1 | a2 | a3 |\n| r1 |  | r2 | r3 |\n| b1 | n2 | b2 | b3 |\n| c1 | n3 | c2 | c3 |",
    );
  });

  test("[PROSE-25] a column that one removes goes from the row that the other adds, and its words go beside it", () => {
    const id = table();
    expect(both({ op: "insert", at: { blocks: [id], row: 2 }, side: "after", content: { markdown: "| r1 | r2 | r3 |" } }, { op: "delete", target: { blocks: [id], col: 2 }, force: true })).toBe(
      "| h1 | h3 |\n|---|---|\n| a1 | a3 |\n| r1<br><br>r2 | r3 |\n| b1 | b3 |\n| c1 | c3 |",
    );
  });

  test("[PROSE-25] cells that two people merge over each other shrink until none covers another", () => {
    const id = table();
    const text = both({ op: "set", target: { blocks: [id], row: 2, col: 1 }, colspan: 2 }, { op: "set", target: { blocks: [id], row: 2, col: 2 }, colspan: 2 });
    expect(widthsOf(text).size).toBe(1);
    expect(wordsIn(text)).toStrictEqual(expect.arrayContaining(["a1", "a2", "a3"]));
  });

  test("[PROSE-25] a table without rows is removed", () => {
    const id = table();
    expect(both({ op: "delete", target: { blocks: [id], row: 1 }, force: true }, { op: "delete", target: { blocks: [id], row: 2 }, force: true })).toContain("| c1 |");
    const two = writtenAs("| a |\n|---|\n| b |");
    const sent = [1, 2].flatMap((row) => editedBy(two, { client: row, op: { op: "delete", target: { blocks: [idOf(two)], row }, force: true } }));
    for (const update of sent) save(two, worked(merging(two, update)));
    expect(readText(two)).not.toContain("|");
  });

  test("[PROSE-25] a merge that would leave a table of more than 10,000 cells is refused", () => {
    const store = writtenAs(`${line(60, "c")}\n|${"---|".repeat(60)}`);
    const id = idOf(store);
    const columns = editedBy(store, { client: 1, op: { op: "insert", at: { blocks: [id], col: 60 }, side: "after", content: { markdown: line(60, "n") } } });
    const rows = editedBy(store, { client: 2, op: { op: "insert", at: { blocks: [id], row: 1 }, side: "after", content: { markdown: Array.from({ length: 99 }, () => "| r |").join("\n") } } });
    for (const update of columns) save(store, worked(merging(store, update)));

    expect(rows.map((update) => merging(store, update))).toStrictEqual([{ ok: false, refusal: { error: "InvalidParams", message: expect.stringMatching(/more than 10000 cells/u) as unknown } }]);
  });
});

/** What a document reads as once an editor put markers at its end. */
const withMarkers = (...markers: (Record<string, unknown> | string)[]): string => {
  const store = writtenAs("before");
  mergedInto(store, doneBy(store, (text) => { partsPut(text, markers); }));
  return readText(store).split("\n").filter((shown) => !shown.startsWith("@")).join("\n");
};

describe("markers of tables, which editors write in any order", () => {
  test("[PROSE-27] a table is the markers of its parts, each before what it holds, up to its end", () => {
    expect(withMarkers(TABLE, rowPart("r1"), cell("c1"), bullet("b1"), cell("c2"), rowPart("r2"), cell("c1"), END)).toBe("before\n| -  |  |\n|---|---|\n|  |  |");
  });

  test.each<[string, Record<string, unknown>[]]>([
    ["a table without an end", [TABLE, rowPart("r1"), cell("c1")]],
    ["an end without a table", [END]],
    ["a row and a cell of no table", [rowPart("r1"), cell("c1")]],
    ["a table without cells", [TABLE, rowPart("r1"), END]],
  ])("[PROSE-25] %s is taken away", (_, markers) => {
    expect(withMarkers(...markers)).toBe("before");
  });

  test("[PROSE-27] what is before the first row and cell of a table goes into the first cell", () => {
    expect(withMarkers(TABLE, bullet("b1"), rowPart("r1"), bullet("b2"), cell("c1"), bullet("b3"), END)).toBe("before\n| - <br>- <br>-  |\n|---|");
  });

  test("[PROSE-25] what is written in a table stays when all its rows are gone", () => {
    expect(withMarkers(TABLE, "left", bullet("b1"), cell("c1"), bullet("b2"), END)).toContain("before\n- left\n");
  });

  test("[PROSE-25] two cells of one column in a row are one, and one whose column is empty gets a column", () => {
    expect(withMarkers(TABLE, rowPart("r1"), cell("c1"), bullet("b1"), cell("c1"), bullet("b2"), cell(""), END)).toBe("before\n| - <br>-  |  |\n|---|---|");
  });
});

test("[PROSE-19] words that two people move to another cell at once, in before they go, stand once", () => {
  const document = writtenAs("| a | one |\n|---|---|\n| b | c |");
  const moved = (): Uint8Array => doneBy(document, (text) => {
    const edit = new Transform(schema.node("doc", null, blocksIn(text)));
    const cells = edit.doc.child(0).child(0);
    const words = cells.child(1).child(0);
    const end = 1 + cells.child(0).nodeSize;
    const at = end + 2 + words.nodeSize;
    writeEdit(text, edit.insert(end, words).replaceWith(at, at + words.nodeSize, schema.node("textblock")));
  });
  for (const update of [moved(), moved()]) mergedInto(document, update);

  expect(readText(document).match(/one/gu)).toStrictEqual(["one"]);
});

/** The updates that an editor whose Store takes few bytes makes of a change to a document. */
const updatesOf = (document: Kept, change: (edit: Transform) => void): Uint8Array[] => {
  const yjs = docFrom(proseModel.state(document));
  const text = yjs.getText(TEXT);
  const edit = new Transform(schema.node("doc", null, blocksIn(text)));
  const updates: Uint8Array[] = [];
  yjs.on("update", (update: Uint8Array) => { updates.push(update); });
  change(edit);
  stepsWritten(text, [[edit], { most: 400 }]);
  return updates;
};

const rowsAdded = (edit: Transform): void => {
  const before = edit.doc.child(0);
  const rows = Array.from({ length: 5 }, (_each, at) => {
    const second = before.child(1);
    return second.type.create({ id: `added${at}` }, second.children.map(({ type, attrs }) => type.create(attrs, schema.node("textblock", { id: `${String(attrs.column)}${at}` }, schema.text(`n${at}`)))));
  });
  edit.insert(before.nodeSize - 1, rows);
};

const tableAdded = (edit: Transform): void => {
  edit.insert(edit.doc.content.size, blocksIn(docFrom(proseModel.state(writtenAs(START))).getText(TEXT)));
};

test.each([
  { name: "rows are added to a table", change: rowsAdded, written: () => writtenAs(START) },
  { name: "a table is added", change: tableAdded, written: () => kept() },
])("[PROSE-46] [PROSE-25] when $name by one edit that is more than the Store takes, no update leaves a part that the Store removes", ({ change, written }) => {
  const document = written();
  const notices = updatesOf(document, change).map((update) => mergedInto(document, update)?.notices);
  expect(new Set(notices.flat())).toStrictEqual(new Set());
  expect(blocksIn(docFrom(proseModel.state(document)).getText(TEXT)).filter(({ type }) => type.name === "table")).toHaveLength(1);
});

const tall = (rowspan: number): unknown[] => [{ op: "set", target: { blocks: [idOf(writtenAs(START))], row: 2, col: 1 }, rowspan }];

const asked = (document: Kept, [ops, maxUpdateBytes]: [unknown[], number]): unknown => {
  const verdict = proseModel.edit(document, { ...editing(ops), maxUpdateBytes });
  return verdict.ok ? "done" : verdict.refusal.code;
};

const typed = (length: number): unknown[] => [{ op: "insert", at: { blocks: [idOf(writtenAs(START))], row: 2, col: 1 }, side: "end", content: { text: "w".repeat(length) } }];

test("[PROSE-46] [PROSE-11] an agent's edit that makes a row too large for one update is refused, however large the table is", () => {
  const large = writtenAs(START);
  editedIn(large, ...typed(5000));

  expect([asked(writtenAs(START), [typed(5000), 4000]), asked(writtenAs(START), [typed(500), 4000]), asked(writtenAs(START), [tall(3), 2000]), asked(writtenAs(START), [tall(1), 2000])]).toStrictEqual(["row_too_large", "done", "row_too_large", "no_change"]);
  expect(asked(large, [[{ op: "delete", target: { find: "w" }, force: true }], 4000])).not.toBe("row_too_large");
  expect(asked(large, [[{ op: "set", target: { blocks: [idOf(large)], row: 1 }, color: "green" }], 4000])).toBe("done");
});

test("[PROSE-25] [PROSE-41] a cell written twice stays once, with the threads of both once each, and nothing else that the other says", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  partsPut(text, [TABLE, rowPart("r1"), cell("c1"), "a", { type: "textblock", id: "b1" }, cell("c1"), "b", { type: "textblock", id: "b2" }, END]);
  const run = (at: number): string => {
    const { client, clock } = Y.createRelativePositionFromTypeIndex(text, at).item ?? Y.createID(0, 0);
    return `${String(client)}.${String(clock)}.1`;
  };
  const spans = spansOf(yjs);
  spans.set("k1", { kind: "comment", thread: "t1", runs: run(2) });
  spans.set("k2", { kind: "comment", thread: "t1", runs: run(5) });
  spans.set("k3", { kind: "comment", thread: "t2", runs: run(5) });
  spans.set("k4", { kind: "set", s: "sugg1", by: "agent", to: { color: "green" }, runs: run(5) });
  const document = kept();
  mergedInto(document, Y.encodeStateAsUpdate(yjs));

  expect(readText(document, "outline")).toContain("(row 1 col 1: comment=t2, comment=t1) | a b |");
});

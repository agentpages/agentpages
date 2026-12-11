import { expect, test } from "vitest";
import { type DocWorld, docWorld } from "./support/doc-world.ts";
import { op, PAGE, viewerId } from "./support/store.ts";

const textOf = (answer: unknown): string => (typeof answer === "object" && answer !== null && "text" in answer ? String(answer.text) : JSON.stringify(answer));

/** The id and the hash on the first line of an answer. */
const headOf = (answer: unknown): { id: string; hash: string } => {
  const { id = "", hash = "" } = /^@(?<id>\w+) (?<hash>[0-9a-f]{8})/u.exec(textOf(answer))?.groups ?? {};
  return { id, hash };
};

const markdownOf = async ({ agent }: DocWorld, input: Record<string, unknown> = {}): Promise<string> =>
  textOf(await agent("doc_read", { view: { kind: "document" }, ...input }))
    .split("\n")
    .filter((line) => !line.startsWith("@"))
    .join("\n");

const write = (opNumber: number, markdown: string): [string, Record<string, unknown>] => [
  "doc_edit",
  { opId: op(opNumber), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }] },
];

const writeIn = (tab: string, [opNumber, markdown]: [number, string]): [string, Record<string, unknown>] => {
  const [tool, input] = write(opNumber, markdown);
  return [tool, { ...input, tab }];
};

const commit = (opNumber: number, ...ops: unknown[]): [string, Record<string, unknown>] => ["state_commit", { opId: op(opNumber), scope: "page", ops }];

const putTab = (id: string, data: Record<string, unknown>): Record<string, unknown> => ({ op: "put", collection: "tabs", id, data });

const STATUS = { op: "put", collection: "enums", id: "status", data: { name: "Status", options: [{ id: "o1", name: "To do" }, { id: "o2", name: "Done", color: "green" }] } };

test("[DOC-22] [PROSE-26] an agent adds, renames and orders tabs, writes in one, and is told of a tab that is not there", async () => {
  const doc = await docWorld();
  await doc.agent(...commit(1, putTab("t2", { name: "Budget", order: 2 }), putTab("main", { name: "Plan", order: 3 }), putTab("t3", { name: "Risks", order: 1 })));
  await doc.agent(...writeIn("t2", [2, "Costs"]));

  await expect(doc.agent("doc_read", { view: { kind: "tabs" } })).resolves.toStrictEqual({ revision: 0, text: "@t3 Risks\n@t2 Budget\n@main Plan" });
  await expect(markdownOf(doc, { tab: "t2" })).resolves.toBe("Costs");
  await expect(markdownOf(doc)).resolves.toBe("The document has no text yet. Insert some at { \"root\": true }.");
  await expect(doc.agent(...writeIn("t9", [3, "x"]))).resolves.toMatchObject({ error: "InvalidParams", code: "tab_none", message: expect.stringContaining("t3 (Risks), t2 (Budget), main (Plan)") as unknown });
});

test("[DOC-23] [PROSE-26] tabs nest under another, and a tab under itself is at the top", async () => {
  const doc = await docWorld();
  await doc.agent(...commit(1, putTab("t2", { name: "Costs", order: 1, parent: "main" }), putTab("t3", { name: "Travel", order: 2, parent: "t2" }), putTab("t4", { name: "Loop", order: 3, parent: "t5" }), putTab("t5", { name: "Back", order: 4, parent: "t4" })));

  await expect(doc.agent("doc_read", { view: { kind: "tabs" } })).resolves.toMatchObject({ text: "@main Tab 1\n  @t2 Costs\n    @t3 Travel\n@t4 Loop\n@t5 Back" });
});

test("[DOC-24] [DOC-25] [PROSE-27] a link to a tab reads under its name now, and once the tab is gone says so", async () => {
  const doc = await docWorld();
  await doc.agent(...commit(1, putTab("t2", { name: "Budget", order: 1 })));
  await doc.agent(...write(2, "See :tab[budget] and :tab[Nowhere]"));
  await doc.agent(...commit(3, putTab("t2", { name: "Costs", order: 1 })));
  const renamed = await markdownOf(doc);
  await doc.agent(...commit(4, { op: "delete", collection: "tabs", id: "t2" }));

  expect(renamed).toBe(String.raw`See :tab[Costs]{id=t2} and \:tab\[Nowhere]`);
  await expect(markdownOf(doc)).resolves.toBe(String.raw`See :tab[]{id=t2 gone} and \:tab\[Nowhere]`);
});

test("[DOC-36] [PROSE-27] an agent writes a date, reads it back as one, and changes it", async () => {
  const doc = await docWorld();
  const made = await doc.agent(...write(1, "Due :date[2026-09-29] and :date[2026-02-30]"));
  const { id, hash } = headOf(made);
  await doc.agent("doc_edit", { opId: op(2), ops: [{ op: "replace", target: { blocks: [id] }, content: { markdown: "Due :date[2026-10-01]" }, ifHash: hash }] });

  expect(made).toMatchObject({ notices: ["A date is a day that exists, as in :date[2026-09-29], so this is plain text: :date[2026-02-30]"] });
  await expect(markdownOf(doc)).resolves.toBe("Due :date[2026-10-01]");
});

test("[DOC-37] [PROSE-27] a mention names the owner as me, and others only when they wrote their own name", async () => {
  const doc = await docWorld();
  const [ann, ben] = [viewerId({ subject: "ann", pageId: PAGE }), viewerId({ subject: "ben", pageId: PAGE })];
  const named = (id: string, [opNumber, name]: [number, string]): Promise<unknown> =>
    doc.viewer("ann", { method: "agentpages/state/commit", params: { scope: "page", opId: op(opNumber), ops: [{ op: "put", collection: "people", id, data: { name } }] } });
  await named(ann, [1, "Ann"]);
  await named(ben, [2, "Not Ben"]);
  const made = await doc.agent(...write(3, `:mention[me] asks :mention[]{id=${ann}} and :mention[]{id=${ben}}`));

  expect(made).toMatchObject({ notices: [expect.stringContaining(`No one who opened the page has the id ${ben}`)] });
  await expect(markdownOf(doc)).resolves.toBe(`:mention[me] asks :mention[Ann]{id=${ann}} and \\:mention\\[]{id=${ben}}`);
});

test("[DOC-38] [DOC-39] [PROSE-27] dropdowns share one list, so a choice renamed in it is renamed in each", async () => {
  const doc = await docWorld();
  await doc.agent(...commit(1, STATUS));
  const made = await doc.agent(...write(2, "| Task | State |\n|-|-|\n| Ship | :pick[done]{enum=Status} |\n| Test | :pick[]{enum=status} |\n\n:pick[Later]{enum=status}"));
  await doc.agent(...commit(3, { ...STATUS, data: { name: "Status", options: [{ id: "o1", name: "To do" }, { id: "o2", name: "Shipped", color: "blue" }] } }));

  expect(made).toMatchObject({ notices: ["Later is no choice of Status: To do, Done, so :pick[Later]{enum=status} is plain text."] });
  await expect(markdownOf(doc)).resolves.toBe("| Task | State |\n|---|---|\n| Ship | :pick[Shipped]{enum=status} |\n| Test | :pick[]{enum=status} |\n\\:pick\\[Later]{enum=status}");
});

test("[DOC-74] [PROSE-6] an agent changes every place some words are, or the one it picks", async () => {
  const doc = await docWorld();
  await doc.agent(...write(1, "a cat, a cat\n\nthe cat"));
  await doc.agent("doc_edit", { opId: op(2), ops: [{ op: "replace", target: { find: "cat", all: true }, content: { text: "dog" } }] });
  await doc.agent("doc_edit", { opId: op(3), ops: [{ op: "replace", target: { find: "dog", nth: 2 }, content: { text: "owl" } }] });
  const both = await doc.agent("doc_edit", { opId: op(4), ops: [{ op: "delete", target: { find: "dog", all: true, nth: 1 } }] });

  await expect(markdownOf(doc)).resolves.toBe("a dog, a owl\nthe dog");
  expect(both).toMatchObject({ error: "InvalidParams", code: "wrong_target", opIndex: 0 });
});

test("[DOC-82] [PROSE-28] an agent reads only the blocks that changed since a revision", async () => {
  const doc = await docWorld();
  await doc.agent(...write(1, "one\n\ntwo\n\nthree\n\nfour"));
  await doc.agent("doc_edit", { opId: op(2), ops: [{ op: "replace", target: { find: "three" }, content: { text: "3" } }, { op: "delete", target: { find: "one" } }] });

  await expect(doc.agent("doc_read", { view: { kind: "since", revision: 1 } })).resolves.toMatchObject({ revision: 2, text: expect.stringMatching(/^@root \w+\n@gap 1\n@\w+ \w+\n3\n@gap 1\n@gone \w+$/u) as unknown });
  await expect(doc.agent("doc_read", { view: { kind: "since", revision: 2 } })).resolves.toMatchObject({ text: "Nothing changed." });
  await expect(doc.agent("doc_read", { view: { kind: "since", revision: 9 } })).resolves.toMatchObject({ error: "NotFound" });
});

test("[DOC-85] [DOC-86] [PROSE-28] an agent reads a tab as it was, and brings it back unless it changed since", async () => {
  const doc = await docWorld();
  await doc.agent(...write(1, "first"));
  await doc.agent("doc_edit", { opId: op(2), ops: [{ op: "replace", target: { find: "first" }, content: { text: "second" } }] });
  const restore = (opNumber: number, ifRevision: number): Promise<unknown> =>
    doc.agent(...commit(opNumber, { op: "restore", collection: "body", id: "main", revision: 1, ifRevision }));

  await expect(markdownOf(doc, { revision: 1 })).resolves.toBe("first");
  await expect(restore(3, 1)).resolves.toMatchObject({ error: "Conflict" });
  await expect(restore(4, 2)).resolves.toMatchObject({ commit: { changes: [{ revision: 3 }] } });
  await expect(markdownOf(doc)).resolves.toBe("first");
});

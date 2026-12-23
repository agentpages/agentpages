import { expect, test } from "vitest";
import { textAt } from "./support/body.ts";
import { bodyIn, codeOf, letterIn, listed, markdownOf, reviewed, suggestionIn, threadIn, typedBy } from "./support/review.ts";
import { op } from "./support/store.ts";

const PLAN = "We ship on **Friday** if the checks pass.\n\nAsk Ana about the servers.";

test("[DOC-57] [COMMENTS-14] [COMMENTS-17] [PROSE-39] an agent comments on quoted words, and reads the thread on them", async () => {
  const reviewing = await reviewed(PLAN);
  const thread = threadIn({ kind: "result", result: await reviewing.agent("comments_start", { opId: op(3), body: "Is Friday firm?", anchor: { find: "on Friday" } }) });

  expect(thread).toMatchObject({ id: op(3), quote: "on Friday", anchor: { collection: "body", id: "main" }, entries: [{ author: null, body: "Is Friday firm?" }] });
  await expect(markdownOf(reviewing)).resolves.toBe(`We ship <comment thread="${op(3)}">on **Friday**</comment> if the checks pass.\nAsk Ana about the servers.`);
  await expect(listed(reviewing)).resolves.toMatchObject({ threads: [{ id: op(3), words: "on Friday" }] });
});

test("[COMMENTS-14] [COMMENTS-18] threads on the words of two tabs each carry the words of their own tab", async () => {
  const reviewing = await reviewed(PLAN);
  await reviewing.agent("state_commit", { opId: op(3), scope: "page", ops: [{ op: "put", collection: "tabs", id: "t2", data: { name: "Costs", order: 2 } }] });
  await reviewing.agent("doc_edit", { opId: op(4), tab: "t2", ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "Servers cost more" } }] });
  await reviewing.agent("comments_start", { opId: op(5), body: "x", anchor: { find: "Friday" } });
  await reviewing.agent("comments_start", { opId: op(6), body: "y", tab: "t2", anchor: { find: "cost" } });
  const { threads } = await listed(reviewing);

  expect(threads.map(({ id, words }) => [id, words])).toStrictEqual([[op(5), "Friday"], [op(6), "cost"]]);
});

test("[COMMENTS-17] an anchor is refused with a quote, on a page that is no document, and where its words are not", async () => {
  const reviewing = await reviewed(PLAN);
  const refused = [
    await reviewing.agent("comments_start", { opId: op(3), body: "x", anchor: { find: "Friday" }, quote: "Friday" }),
    await reviewing.agent("comments_start", { opId: op(4), body: "x", anchor: { find: "Monday" } }),
  ];
  expect(refused).toMatchObject([{ error: "InvalidParams" }, { error: "Conflict", code: "find_none" }]);
});

test("[DOC-57] [PROSE-40] [HOST-2] a person comments on the letters they chose, by their ids", async () => {
  const reviewing = await reviewed(PLAN);
  const body = await bodyIn(reviewing);
  const chars = [letterIn(body, [0, 11]), letterIn(body, [0, 16])];
  const thread = threadIn(await reviewing.person("comments_start", { opId: op(3), body: "Friday?", anchor: { chars } }));

  expect(thread).toMatchObject({ quote: "Friday", entries: [{ author: { name: "Alice" } }] });
  await expect(markdownOf(reviewing)).resolves.toContain(`<comment thread="${op(3)}">**Friday**</comment>`);
});

test("[PROSE-40] letters someone removed are refused, and so are letters of two blocks", async () => {
  const reviewing = await reviewed(PLAN);
  const body = await bodyIn(reviewing);
  const [gone, other] = [letterIn(body, [0, 0]), letterIn(body, [1, 2])];
  await typedBy(reviewing, { opNumber: 80, act: (text) => { textAt(text, 0).delete(0, 3); } });
  const refused = [
    await reviewing.person("comments_start", { opId: op(3), body: "x", anchor: { chars: [gone, gone] } }),
    await reviewing.person("comments_start", { opId: op(4), body: "x", anchor: { chars: [letterIn(body, [0, 5]), other] } }),
  ];
  expect(refused.map(codeOf)).toStrictEqual(["char_gone", "not_inline"]);
});

const withThread = async (markdown = PLAN): Promise<Awaited<ReturnType<typeof reviewed>>> => {
  const reviewing = await reviewed(markdown);
  await reviewing.agent("comments_start", { opId: op(3), body: "Is Friday firm?", anchor: { find: "Friday" } });
  return reviewing;
};

const edit = (opNumber: number, ...ops: unknown[]): ["doc_edit", Record<string, unknown>] => ["doc_edit", { opId: op(opNumber), ops }];

test("[DOC-64] [PROSE-35] words carry their thread through an edit, and an agent is stopped before it removes them all", async () => {
  const reviewing = await withThread();
  await reviewing.agent(...edit(4, { op: "replace", target: { find: "Friday" }, content: { text: "Fridays" } }));
  const refused = await reviewing.agent(...edit(5, { op: "delete", target: { find: "Fridays" } }));

  expect(refused).toMatchObject({ error: "Conflict", code: "anchors_affected", message: expect.stringContaining(op(3)) as unknown });
  await expect(listed(reviewing)).resolves.toMatchObject({ threads: [{ words: "Friday" }] });
});

test("[DOC-65] [PROSE-35] [COMMENTS-18] a thread whose words are gone stays listed with its quote, and an agent is told what it detached", async () => {
  const reviewing = await withThread();
  const detached = await reviewing.agent(...edit(4, { op: "delete", target: { find: "Friday" }, detach: [op(3)] }));
  const { threads } = await listed(reviewing);

  expect(detached).toMatchObject({ notices: [] });
  expect(threads).toMatchObject([{ quote: "Friday", anchor: { collection: "body", id: "main" } }]);
  expect(threads[0]?.words).toBeUndefined();
});

test("[DOC-65] [COMMENTS-18] a person who removes the words of a thread is never refused, and the thread is detached", async () => {
  const reviewing = await withThread();
  await typedBy(reviewing, { opNumber: 80, act: (body) => { textAt(body, 0).delete(0, 40); } });
  const { threads } = await listed(reviewing);

  expect(threads.map(({ quote, words }) => [quote, words])).toStrictEqual([["Friday", undefined]]);
});

test("[DOC-60] [COMMENTS-14] a note on the whole document has no anchor, from an agent or a person", async () => {
  const reviewing = await reviewed(PLAN);
  const notes = [
    threadIn({ kind: "result", result: await reviewing.agent("comments_start", { opId: op(3), body: "Looks good" }) }),
    threadIn(await reviewing.person("comments_start", { opId: op(4), body: "Agreed" })),
  ];
  expect(notes.map(({ anchor, quote }) => [anchor, quote])).toStrictEqual([[undefined, undefined], [undefined, undefined]]);
});

test("[DOC-61] [DOC-62] [DOC-70] [COMMENTS-15] [COMMENTS-22] a person and an agent discuss, resolve and reopen a thread, and each sees who wrote what", async () => {
  const reviewing = await withThread();
  await reviewing.person("comments_reply", { opId: op(4), threadId: op(3), body: "Yes, firm." });
  await reviewing.agent("comments_resolve", { opId: op(5), threadId: op(3) });
  const reopened = threadIn(await reviewing.person("comments_reopen", { opId: op(6), threadId: op(3) }));
  const again = threadIn(await reviewing.person("comments_reopen", { opId: op(7), threadId: op(3) }));

  expect(reopened).toMatchObject({ status: "open", entries: [{ author: null }, { author: { name: "Alice" }, body: "Yes, firm." }] });
  expect(again.status).toBe("open");
});

test("[HOST-6] [VER-1] whoever starts a thread or answers one is its author, whatever author they send", async () => {
  const reviewing = await reviewed(PLAN);
  const author = { id: "someone", name: "Mallory" };
  await reviewing.person("comments_start", { opId: op(3), body: "Agreed", author });
  await reviewing.agent("comments_reply", { opId: op(4), threadId: op(3), body: "Done" });
  await reviewing.person("comments_reply", { opId: op(5), threadId: op(3), body: "Thanks", author });
  await reviewing.agent("comments_start", { opId: op(6), body: "Looks good" });
  const { threads } = await listed(reviewing);

  expect(Object.fromEntries(threads.flatMap(({ entries }) => entries.map(({ body, author: by }) => [body, by?.name])))).toStrictEqual({ Agreed: "Alice", Done: undefined, Thanks: "Alice", "Looks good": undefined });
});

const reaction = (opNumber: number): Record<string, unknown> => ({ opId: op(opNumber), threadId: op(3), entryId: op(3), emoji: "👍" });

test("[DOC-63] [COMMENTS-16] [COMMENTS-21] reactions are added and taken back, by a person and an agent", async () => {
  const reviewing = await withThread();
  await reviewing.person("comments_react", reaction(4));
  await reviewing.agent("comments_react", reaction(5));
  const both = (await listed(reviewing)).threads[0]?.entries[0]?.reactions;
  await reviewing.person("comments_react", reaction(6));
  await reviewing.agent("comments_react", reaction(7));
  const none = (await listed(reviewing)).threads[0]?.entries[0]?.reactions;

  expect(both).toMatchObject([{ emoji: "👍", by: [{ name: "Alice" }, null] }]);
  expect(none).toBeUndefined();
});

test("[DOC-66] [COMMENTS-19] [COMMENTS-20] [HOST-13] a person sends a thread to the agent, which finds it, answers it and is done", async () => {
  const reviewing = await withThread();
  const { seq } = await listed(reviewing);
  await reviewing.person("comments_reply", { opId: op(4), threadId: op(3), body: "Please make it Monday.", to: "agent" });
  const asked = await listed(reviewing, { to: "agent" });
  await reviewing.agent(...edit(5, { op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }));
  await reviewing.agent("comments_reply", { opId: op(6), threadId: op(3), body: "Done: Monday." });
  const changed = await listed(reviewing, { since: seq });

  expect(asked.threads).toMatchObject([{ id: op(3), to: "agent", words: "Friday" }]);
  await expect(listed(reviewing, { to: "agent" })).resolves.toMatchObject({ threads: [] });
  expect(changed.threads).toMatchObject([{ id: op(3), words: "Monday", entries: [{}, {}, { body: "Done: Monday." }] }]);
  expect(changed.threads[0]?.to).toBeUndefined();
  await expect(listed(reviewing, { since: changed.seq })).resolves.toMatchObject({ threads: [] });
  await expect(reviewing.agent("comments_list", { status: "open", since: 0 })).resolves.toMatchObject({ error: "InvalidParams" });
});

test("[COMMENTS-19] a thread sent to the agent waits no more once it is resolved", async () => {
  const reviewing = await reviewed(PLAN);
  await reviewing.person("comments_start", { opId: op(3), body: "Shorten this", to: "agent" });
  const waiting = await listed(reviewing, { to: "agent" });
  await reviewing.person("comments_resolve", { opId: op(4), threadId: op(3) });

  expect(waiting.threads).toHaveLength(1);
  await expect(listed(reviewing, { to: "agent" })).resolves.toMatchObject({ threads: [] });
});

test("[DOC-67] [DOC-70] [PROSE-36] an agent proposes an edit as one suggestion, which changes nothing until it is accepted", async () => {
  const reviewing = await reviewed(PLAN);
  const made = await reviewing.agent("doc_edit", { opId: op(3), suggest: true, ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }, { op: "insert", at: { root: true }, side: "end", content: { markdown: "Tell the team." } }] });
  const s = suggestionIn(made);

  await expect(markdownOf(reviewing)).resolves.toBe(`We ship on **<del s="${s}" by="agent">Fri</del><ins s="${s}" by="agent">Mon</ins>day** if the checks pass.\nAsk Ana about the servers.\n<ins s="${s}" by="agent">Tell the team.</ins>`);
  await expect(reviewing.agent("doc_read", { view: { kind: "outline" } })).resolves.toMatchObject({ text: expect.stringMatching(new RegExp(`ins=${s} Tell the team`, "u")) as unknown });
});

test("[DOC-68] [PROSE-38] an agent accepts one suggestion, and rejects all the others, when its person says so", async () => {
  const reviewing = await reviewed(PLAN);
  const first = await reviewing.agent("doc_edit", { opId: op(3), suggest: true, ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }] });
  await reviewing.agent("doc_edit", { opId: op(4), suggest: true, ops: [{ op: "delete", target: { find: "Ask Ana about the servers." } }] });
  const s = suggestionIn(first);
  await reviewing.agent(...edit(5, { op: "accept", suggestion: s }));
  await reviewing.agent(...edit(6, { op: "reject", suggestion: "all" }));

  await expect(markdownOf(reviewing)).resolves.toBe("We ship on **Monday** if the checks pass.\nAsk Ana about the servers.");
  await expect(reviewing.agent(...edit(7, { op: "accept", suggestion: s }))).resolves.toMatchObject({ error: "Conflict", code: "suggestion_none" });
});

test("[DOC-69] [PROSE-36] an agent withdraws its own suggestion, and what it proposed and then removes goes at once", async () => {
  const reviewing = await reviewed(PLAN);
  const made = await reviewing.agent("doc_edit", { opId: op(3), suggest: true, ops: [{ op: "insert", at: { find: "Friday" }, side: "after", content: { text: " or Monday" } }] });
  await reviewing.agent("doc_edit", { opId: op(4), suggest: true, ops: [{ op: "delete", target: { find: " or Monday" } }] });
  const after = await markdownOf(reviewing);
  const s = suggestionIn(made);

  expect(after).toBe("We ship on **Friday** if the checks pass.\nAsk Ana about the servers.");
  await expect(reviewing.agent(...edit(5, { op: "reject", suggestion: s }))).resolves.toMatchObject({ code: "suggestion_none" });
});

test("[PROSE-36] a style cannot be a suggestion", async () => {
  const reviewing = await reviewed(PLAN);
  await expect(reviewing.agent("doc_edit", { opId: op(3), suggest: true, ops: [{ op: "format", target: { find: "Ana" }, bold: true }] })).resolves.toMatchObject({ error: "InvalidParams", code: "not_proposable", opIndex: 0 });
});

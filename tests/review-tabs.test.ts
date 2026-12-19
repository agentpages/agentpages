import { fromBase64 } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { docRead, textIn } from "./support/documents.ts";
import { atEnd, fence } from "./support/markdown.ts";
import { listed, markdownOf, type Reviewed, reviewed, suggestionIn } from "./support/review.ts";
import { HTML, op, uuid } from "./support/store.ts";

const CHART = fence("chart", '{"mark": "bar", "x": "Month", "y": ["Sales"], "title": "Sales by month"}\n\nMonth,Sales\nMay,3');

const PICTURE = '![A small dot](file:dot "The dot")';

/** A document with a second tab that says when to ship. */
const withTabs = async (): Promise<Reviewed> => {
  const reviewing = await reviewed("The plan");
  await reviewing.agent("state_commit", { scope: "page", opId: op(20), ops: [{ op: "put", collection: "tabs", id: "t2", data: { name: "Budget", order: 1 } }] });
  await reviewing.agent("doc_edit", { opId: op(21), tab: "t2", ops: [atEnd("We ship on Friday")] });
  return reviewing;
};

const readTab = async ({ agent }: Reviewed, tab: string): Promise<string> => textIn(await agent("doc_read", docRead({ kind: "document" }, tab)[1]));

/** The ids of the blocks of the first tab, in order. */
const idsIn = async (reviewing: Reviewed): Promise<string[]> => [...(await readTab(reviewing, "main")).matchAll(/^@(\w+) [0-9a-f]{8}/gmu)].slice(1).map(([, id = ""]) => id);

test("[DOC-56] [COMMENTS-17] [COMMENTS-18] a comment is in the tab it names, and is listed with that tab and its words", async () => {
  const reviewing = await withTabs();
  await reviewing.person("comments_start", { opId: op(3), body: "Firm?", tab: "t2", anchor: { find: "Friday" } });
  const { threads } = await listed(reviewing);

  expect(threads).toMatchObject([{ anchor: { collection: "body", id: "t2" }, quote: "Friday", words: "Friday" }]);
  expect(await readTab(reviewing, "t2")).toContain(`<comment thread="${op(3)}">Friday</comment>`);
  expect(await readTab(reviewing, "main")).not.toContain("<comment");
});

test("[COMMENTS-17] a comment in a tab that is not there, or with a tab and no anchor, is refused", async () => {
  const { agent } = await withTabs();

  await expect(agent("comments_start", { opId: op(3), body: "x", tab: "gone", anchor: { find: "Friday" } })).resolves.toMatchObject({ code: "tab_none" });
  await expect(agent("comments_start", { opId: op(4), body: "x", tab: "t2" })).resolves.toMatchObject({ error: "InvalidParams", message: expect.stringContaining("`anchor`") as unknown });
});

test("[DOC-67] [DOC-68] [PROSE-36] [PROSE-38] a suggestion in another tab changes that tab alone, once it is accepted there", async () => {
  const reviewing = await withTabs();
  const made = await reviewing.agent("doc_edit", { opId: op(3), tab: "t2", suggest: true, ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }] });
  const accept = { op: "accept", suggestion: suggestionIn(made) };
  const elsewhere = await reviewing.agent("doc_edit", { opId: op(4), ops: [accept] });
  await reviewing.agent("doc_edit", { opId: op(5), tab: "t2", ops: [accept] });

  expect(elsewhere).toMatchObject({ code: "suggestion_none" });
  expect(await readTab(reviewing, "t2")).toMatch(/\nWe ship on Monday$/u);
  expect(await markdownOf(reviewing)).toBe("The plan");
});

/** A document with a picture, a chart, a formula, another page and an empty block. */
const withVisuals = async (): Promise<Reviewed> => {
  const reviewing = await reviewed("Start");
  await reviewing.agent("files_put", { opId: op(20), id: "dot", name: "dot.png", mimeType: "image/png", blob: "YQ==" });
  await reviewing.agent("pages_publish", { opId: op(21), pageId: uuid(2), baseVersion: 0, title: "Sales", content: { kind: "html", html: HTML } });
  await reviewing.agent("doc_edit", { opId: op(22), ops: [PICTURE, CHART, fence("latex", "x^2"), `::page{id=${uuid(2)}}`].map(atEnd) });
  await reviewing.agent("doc_edit", { opId: op(23), ops: [{ op: "replace", target: { find: "Start" }, content: { text: "" }, force: true }] });
  return reviewing;
};

test("[DOC-57] [COMMENTS-18] [PROSE-41] a comment is on a whole block, also on one without words: it has the caption of a picture and the title of a chart as its words", async () => {
  const reviewing = await withVisuals();
  const ids = await idsIn(reviewing);
  const started = await Promise.all(ids.map((id, at) => reviewing.agent("comments_start", { opId: op(30 + at), body: "Why?", anchor: { blocks: [id] } })));
  const { threads } = await listed(reviewing);
  const words = new Map(threads.map((thread) => [thread.id, thread.words]));

  expect(started.map(({ error }) => error)).toStrictEqual([undefined, undefined, undefined, undefined, undefined]);
  expect(ids.map((_, at) => words.get(op(30 + at)))).toStrictEqual(["", "The dot", "Sales by month", "x^2", ""]);
});

test("[DOC-67] [PROSE-36] another caption, another source and a page that goes are suggestions, which show nothing until they are accepted", async () => {
  const reviewing = await withVisuals();
  const [, picture, , formula, page] = await idsIn(reviewing);
  const ops = [
    { op: "set", target: { blocks: [picture] }, caption: "A dot" },
    { op: "replace", target: { blocks: [formula] }, content: { markdown: fence("latex", "x^3") }, force: true },
    { op: "delete", target: { blocks: [page] }, force: true },
  ];
  const made = await reviewing.agent("doc_edit", { opId: op(3), suggest: true, ops });
  const proposed = await markdownOf(reviewing);
  await reviewing.agent("doc_edit", { opId: op(4), ops: [{ op: "accept", suggestion: suggestionIn(made) }] });
  const accepted = await markdownOf(reviewing);

  expect(proposed).toContain('"The dot"');
  expect(proposed).toContain("::page");
  expect(accepted).toContain('![A small dot](file:dot "A dot")');
  expect(accepted).toContain("x^3");
  expect(accepted).not.toContain("x^2");
  expect(accepted).not.toContain("::page");
});

test("[DOC-57] [PROSE-41] the words of a thread have each chip by its name", async () => {
  const reviewing = await reviewed("Due :date[2026-09-29] at noon");
  const [id] = await idsIn(reviewing);
  await reviewing.agent("comments_start", { opId: op(3), body: "Sure?", anchor: { blocks: [id] } });

  await expect(listed(reviewing)).resolves.toMatchObject({ threads: [{ quote: "Due 2026-09-29 at noon", words: "Due 2026-09-29 at noon" }] });
});

const WITHOUT = ["Suggestions were left out: the file has the text as it stands without them.", "Comments were left out."];

test.each(["md", "docx"])("[DOC-87] [DOC-88] [PROSE-56] a file of a tab in %s has the document as it stands, and says that suggestions and comments were left out", async (format) => {
  const reviewing = await reviewed("We ship on Friday\n\nOld line");
  await reviewing.agent("comments_start", { opId: op(3), body: "Firm?", anchor: { find: "Friday" } });
  await reviewing.agent("doc_edit", { opId: op(4), suggest: true, ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }, { op: "delete", target: { find: "Old line" }, force: true }, atEnd("New line")] });
  const exported = await reviewing.agent("pages_export", { opId: op(5), fileId: "plan", name: "Plan", format });

  expect(exported).toMatchObject({ losses: WITHOUT });
});

test("[DOC-87] [PROSE-56] a Markdown file has no word that is only suggested, and no tag of a comment", async () => {
  const reviewing = await reviewed("We ship on Friday");
  await reviewing.agent("comments_start", { opId: op(3), body: "Firm?", anchor: { find: "Friday" } });
  await reviewing.agent("doc_edit", { opId: op(4), suggest: true, ops: [{ op: "replace", target: { find: "Friday" }, content: { text: "Monday" } }, atEnd("New line")] });
  await reviewing.agent("pages_export", { opId: op(5), fileId: "plan", name: "Plan.md", format: "md" });
  const { blob } = await reviewing.agent("files_get", { id: "plan" });

  expect(new TextDecoder().decode(fromBase64(String(blob))).trim()).toBe("We ship on Friday");
});

import { spansOf, yjsOf } from "@agentpages/prose";
import type { ViewThreads } from "@agentpages/protocol";
import { afterEach, expect, test, vi } from "vitest";
import type * as Y from "yjs";
import { commentIn, commentOnAt } from "../support/body.ts";
import { posOf } from "../support/doc-caret.ts";
import { clickAfter, clickWords } from "../support/doc-clicks.ts";
import { answered, editing, type Editor, mounted, others, press, reset, spansOf as styled, type } from "../support/doc-editor.ts";
import { editingMarkdown } from "../support/doc-tables.ts";
import { hostThreads } from "../support/host-threads.ts";

afterEach(() => { vi.restoreAllMocks(); });

/** What the editor brought into sight, and how. */
const scrolls = (): unknown[][] => {
  const seen: unknown[][] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element, how) { seen.push([this.textContent, how]); });
  return seen;
};

/** An editor of "We ship on Friday" with thread t1 on "Friday" and t2 on "We", and the host of its threads. */
const fridayThreads = (second: [number, number] = [1, 3]): { editor: Editor; host: ReturnType<typeof hostThreads> } => {
  const host = hostThreads();
  const editor = editing(["We ship on Friday"], { threads: host.threads });
  others(editor, (body) => { commentIn(body, ["t1", 12, 18]); commentIn(body, ["t2", ...second]); });
  return { editor, host };
};

test.each<[string, [number, number], ViewThreads]>([
  ["the words of the open threads are shown, and those of the chosen one most", [1, 3], { open: ["t1"], selected: "t1" }],
  ["words that carry two open threads, one of them chosen, are shown as chosen", [12, 18], { open: ["t1", "t2"], selected: "t2" }],
])("[VIEW-10] %s", (...[, second, threads]) => {
  const { editor, host } = fridayThreads(second);
  host.tell(threads);

  expect([...editor.element.querySelectorAll(".thread")].map((span) => [span.textContent, span.className])).toStrictEqual([["Friday", "thread chosen"]]);
});

test("[VIEW-12] a click on the words of an open thread chooses it, and puts the caret there", () => {
  const { editor, host } = fridayThreads();
  host.tell({ open: ["t1"] });
  clickWords(editor, "We");
  clickWords(editor, "ship");
  const before = [...host.selected];
  clickWords(editor, "Friday");

  expect([before, host.selected]).toStrictEqual([[], ["t1"]]);
  expect(editor.view.state.selection.from).toBe(posOf(editor, "Friday") + 3);
});

test("[VIEW-12] a click just after the last letter of a thread chooses it", () => {
  const { editor, host } = fridayThreads();
  host.tell({ open: ["t1"] });
  clickAfter(editor, "Friday");

  expect(host.selected).toStrictEqual(["t1"]);
});

test("[DOC-58] [VIEW-12] a click on the words of a cell with a thread chooses the thread", () => {
  const host = hostThreads();
  const editor = editingMarkdown("| a | b |\n|---|---|\n| c | d |", { threads: host.threads });
  const $d = editor.view.state.doc.resolve(posOf(editor, "d"));
  others(editor, (body) => { commentOnAt(body, ["t1", $d.before($d.depth - 1)]); });
  host.tell({ open: ["t1"] });
  clickWords(editor, "c");
  clickWords(editor, "d");

  expect(host.selected).toStrictEqual(["t1"]);
});

test("[VIEW-10] the words of a newly chosen thread are brought into sight, once", () => {
  const seen = scrolls();
  const { editor, host } = fridayThreads();
  host.tell({ open: ["t1", "t2"] });
  host.tell({ open: ["t1", "t2"], selected: "t1" });
  host.tell({ open: ["t1"], selected: "t1" });
  host.tell({ open: ["t1"] });

  expect(seen).toStrictEqual([["Friday", { block: "nearest" }]]);
  expect(editor.element.querySelectorAll(".thread")).toHaveLength(1);
});

test("[VIEW-10] threads the host told of before the document opened are shown once it does, the chosen one in sight", () => {
  const host = hostThreads();
  const editor = mounted({ threads: host.threads });
  host.tell({ open: ["t1"], selected: "t1" });
  others(editor, (body) => {
    body.insert(0, "We ship on Friday\n");
    commentIn(body, ["t1", 12, 18]);
  });
  const seen = scrolls();
  reset(editor);
  expect([...editor.element.querySelectorAll(".thread")].map((span) => [span.textContent, span.className])).toStrictEqual([["Friday", "thread chosen"]]);
  expect([...editor.element.querySelectorAll<HTMLElement>("[data-thread]")].map(({ dataset }) => dataset.thread)).toStrictEqual(["t1"]);
  expect(seen).toStrictEqual([["Friday", { block: "nearest" }]]);
});

const LETTER: unknown = expect.stringMatching(/^\w+\.\d+$/u);
const ON_FRIDAY = [{ quote: "Friday", anchor: { chars: [LETTER, LETTER] } }];

test.each([
  ["Ctrl-Alt-m", ON_FRIDAY],
  ["Meta-Alt-m", ON_FRIDAY],
  ["Ctrl-Alt-M", ON_FRIDAY],
  ["Ctrl-m", []],
  ["Alt-m", []],
  ["Ctrl-Alt-n", []],
])("[VIEW-11] a person who presses %s on selected words tells the host of their letters, once they are saved", async (keys, composed) => {
  const host = hostThreads();
  const editor = editing(["We ship on |Friday|"], { threads: host.threads });
  host.tell({ open: [] });
  const handled = press(editor, keys);
  await answered(editor);

  expect(host.composed).toMatchObject(composed);
  expect(handled).toBe(composed.length > 0);
});

test("[VIEW-11] a person cannot comment before the host shows threads", () => {
  const host = hostThreads();
  const editor = editing(["We ship on |Friday|"], { threads: host.threads });
  const handled = press(editor, "Ctrl-Alt-m");

  expect([handled, host.composed]).toStrictEqual([false, []]);
});

test("[VIEW-11] the keys to comment do nothing with only a caret in words", async () => {
  const host = hostThreads();
  const editor = editing(["We ship soon|"], { threads: host.threads });
  host.tell({ open: [] });
  const handled = press(editor, "Ctrl-Alt-m");
  await answered(editor);

  expect([handled, host.composed]).toStrictEqual([false, []]);
});

/** Says again everything a map says. */
const saidAgain = (map: Y.Map<unknown>): void => {
  for (const [key, value] of map.entries()) map.set(key, value);
};

test("[DOC-56] a style the person chose to type with stays chosen when others say again what is said of the letters", async () => {
  const editor = editing(["We ship|", "Later"]);
  others(editor, (body) => { commentIn(body, ["t1", 10, 15]); });
  press(editor, "Ctrl-b");
  others(editor, (body) => { saidAgain(spansOf(yjsOf(body))); });
  await type(editor, "x");

  expect(styled(editor, 0)).toStrictEqual([["We ship"], ["x", "bold"]]);
});

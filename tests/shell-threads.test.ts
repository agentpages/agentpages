import { expect, test } from "vitest";
import { LINK, settle } from "./support/host.ts";
import type { Thread } from "@agentpages/protocol";
import { changes, type EnteredShell, entered, FIRST, listed, SECOND, sendDraft as write, shellSubject, thread } from "./support/shell.ts";
import { op } from "./support/store.ts";

/** An open thread on words in the tab `tab`. */
const onWords = (id: string, tab: string): Thread => thread({ id, anchor: { collection: "body", id: tab }, words: "Alpha" });

/** A shell whose threads are `threads`. */
const listing = async (...threads: Thread[]): Promise<EnteredShell> => {
  const subject = shellSubject();
  subject.store.list = () => listed(...threads);
  const entry = await entered(subject);
  entry.frame.on({ kind: "comments", comments: threads.length });
  await settle();
  return entry;
};

const [THIRD, FOURTH] = [op(3), op(4)];

test("[VIEW-10] the view is told of open threads when they change, and again in a new frame", async () => {
  const { shell, frame, frames, store } = await entered();
  expect(frame.told).toStrictEqual([{ open: [] }]);
  shell.write(null, "Draft");
  shell.toggleComments();
  expect(frame.told).toHaveLength(1);
  store.list = () => listed(thread({ anchor: { collection: "body", id: "main" }, words: "Friday" }));
  frame.on({ kind: "comments", comments: 1 });
  await settle();
  expect(frame.told).toStrictEqual([{ open: [] }, { open: [FIRST] }]);
  frame.on({ kind: "version", version: 4 });
  frame.closed();
  await settle();
  expect(frames[1]?.told).toStrictEqual([{ open: [FIRST] }]);
});

test("[VIEW-10] the view is told only open threads with words, and the selected thread with the tab of its words", async () => {
  const { shell, screen, frame } = await listing(onWords(FIRST, "tab-1"), thread({ id: SECOND }), { ...onWords(THIRD, "tab-3"), status: "resolved" }, onWords(FOURTH, "tab-4"));
  expect(screen().page?.comments).not.toHaveProperty("selected");
  expect(frame.told.at(-1)).toStrictEqual({ open: [FIRST, FOURTH] });
  shell.select(FOURTH);
  expect(screen().page?.comments).toMatchObject({ shown: true, selected: FOURTH });
  expect(frame.told.at(-1)).toStrictEqual({ open: [FIRST, FOURTH], selected: FOURTH, tab: "tab-4" });
  shell.select(SECOND);
  expect(frame.told.at(-1)).toStrictEqual({ open: [FIRST, FOURTH], selected: SECOND });
});

test("[VIEW-11] [VIEW-12] what the viewer chose in the view opens the comments on its quote or its thread", async () => {
  const subject = await listing(onWords(FIRST, "tab-1"));
  const { shell, screen, frame } = subject;
  expect(screen().page?.comments).toMatchObject({ shown: false, start: { text: "", sending: false } });
  frame.on({ kind: "compose", anchor: { chars: ["a.1", "a.5"] }, quote: "Chosen text", tab: "tab-1" });
  expect(screen().page?.comments).toMatchObject({ shown: true, start: { text: "", sending: false, quote: "Chosen text" } });
  await write(subject, [null, "Look here"]);
  expect(changes(subject)).toStrictEqual([["comments_start", { body: "Look here", anchor: { chars: ["a.1", "a.5"] }, tab: "tab-1", url: LINK, opId: "id-3" }]]);
  shell.toggleComments();
  frame.on({ kind: "select", threadId: FIRST });
  expect(screen().page?.comments).toMatchObject({ shown: true, selected: FIRST });
  expect(frame.told.at(-1)).toStrictEqual({ open: [FIRST], selected: FIRST, tab: "tab-1" });
});

test("[VIEW-11] [COMMENTS-17] a thread starts on the chosen anchor, with its tab when there is one", async () => {
  const subject = await entered();
  subject.shell.compose({ anchor: { chars: ["a.1", "a.5"] }, quote: "Hello" });
  await write(subject, [null, "Note"]);
  subject.shell.compose({ anchor: { chars: ["b.1", "b.3"] }, quote: "Budget", tab: "t2" });
  await write(subject, [null, "Second"]);
  await write(subject, [null, "Third"]);
  expect(changes(subject)).toStrictEqual([
    ["comments_start", { body: "Note", anchor: { chars: ["a.1", "a.5"] }, url: LINK, opId: "id-2" }],
    ["comments_start", { body: "Second", anchor: { chars: ["b.1", "b.3"] }, tab: "t2", url: LINK, opId: "id-5" }],
    ["comments_start", { body: "Third", url: LINK, opId: "id-8" }],
  ]);
});

test("[VIEW-11] a quote that is dropped leaves the comment on the whole page", async () => {
  const { shell, screen } = await entered();
  shell.compose({ anchor: { chars: ["b.1", "b.4"] }, quote: "Direct quote" });
  shell.compose();
  expect(screen().page?.comments.start).toStrictEqual({ text: "", sending: false });
});

test("[COMMENTS-19] drafts are sent to the agent when asked", async () => {
  const subject = await entered();
  subject.shell.write(null, "Check this");
  subject.shell.send(null, true);
  await settle();
  await write(subject, [FIRST, "Fix it"]);
  subject.shell.write(FIRST, "Again");
  subject.shell.send(FIRST, true);
  await settle();
  expect(changes(subject)).toStrictEqual([
    ["comments_start", { body: "Check this", to: "agent", url: LINK, opId: "id-2" }],
    ["comments_reply", { threadId: FIRST, body: "Fix it", url: LINK, opId: "id-5" }],
    ["comments_reply", { threadId: FIRST, body: "Again", to: "agent", url: LINK, opId: "id-8" }],
  ]);
});

test("[COMMENTS-15] [COMMENTS-16] reopening and reacting to a thread send their host operations", async () => {
  const subject = await entered();
  subject.shell.reopen(FIRST);
  await settle();
  subject.shell.react(FIRST, { entryId: FIRST, emoji: "👍" });
  await settle();
  expect(changes(subject)).toStrictEqual([
    ["comments_reopen", { threadId: FIRST, url: LINK, opId: "id-2" }],
    ["comments_react", { threadId: FIRST, entryId: FIRST, emoji: "👍", url: LINK, opId: "id-5" }],
  ]);
});

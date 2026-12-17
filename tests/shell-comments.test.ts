import type { Answer, HostRequest } from "@agentpages/protocol";
import type { DraftTarget } from "@agentpages/shell";
import { expect, test } from "vitest";
import { failed, gate, inTurn, LINK, settle, UNKNOWN } from "./support/host.ts";
import { isObject } from "./support/json.ts";
import { changes, draftIn, FIRST, listed, result, SECOND, type ShellSubject, shellSubject, thread } from "./support/shell.ts";

const RETENTION_MS = 3_600_000;

/** Reports another count of comments as the host does, to a Store that answers the list with `answer`. */
const relist = async (subject: ShellSubject, answer: Answer): Promise<void> => {
  subject.store.list = () => answer;
  subject.frames[0]?.on({ kind: "comments", comments: 1 });
  await settle();
};

const commenting = async (): Promise<ShellSubject> => {
  const subject = shellSubject();
  subject.shell.open();
  await settle();
  await relist(subject, listed(thread()));
  return subject;
};

const threadsOf = ({ screen }: ShellSubject): unknown => screen().page?.comments.threads.map((shown) => shown.thread.id);

const opIds = (subject: ShellSubject): unknown[] => changes(subject).map(([, input]) => isObject(input) && input.opId);

const write = async (subject: ShellSubject, [target, text]: [DraftTarget, string]): Promise<void> => {
  subject.shell.write(target, text);
  subject.shell.send(target);
  await settle();
};

/** A shell that just failed to send a draft. */
const failedToSend = async (target: DraftTarget, answer = failed("Unavailable")): Promise<ShellSubject> => {
  const subject = await commenting();
  subject.clock.now = 500;
  subject.store.change = () => answer;
  await write(subject, [target, "Hello"]);
  return subject;
};

/** A shell whose next change waits for its answer. */
const holding = async (): Promise<ShellSubject & { answer: (answer: Answer) => void }> => {
  const { promise, open } = gate<Answer>();
  const subject = await commenting();
  subject.store.change = () => promise;
  return { ...subject, answer: open };
};

/** Whether the first two changes are two requests to the Store. */
const areTwo = (subject: ShellSubject): boolean => {
  const [first, second] = opIds(subject);
  return second !== undefined && first !== second;
};

test("[SHELL-8] the comments open and close",async () => {
  const { shell, screen } = await commenting();
  shell.toggleComments();
  expect(screen().page?.comments.shown).toBe(true);
  shell.toggleComments();
  expect(screen().page?.comments.shown).toBe(false);
});

test("[HOST-8] a shell lists no threads before the host has counted the comments, so that it misses none", async () => {
  const { shell, hosts } = shellSubject();
  shell.open();
  await settle();
  expect(hosts).toStrictEqual([]);
});

/** Takes the page from the viewer, in each way there is. */
const endings: [string, (subject: ShellSubject) => void][] = [
  ["was closed", ({ frames }) => { frames[0]?.on({ kind: "closed", error: "Forbidden" }); }],
  ["signed the viewer out", ({ shell }) => { shell.signOut(); }],
];

test.each(endings)("[SHELL-8] a list that failed for now is asked no more once the shell %s", async (_, end) => {
  const subject = await commenting();
  await relist(subject, failed("Unavailable"));
  const asked = subject.hosts.length;
  end(subject);
  subject.waits[0]?.end();
  await settle();
  expect(subject.hosts).toHaveLength(asked);
});

test.each(endings)("[SHELL-8] a comment that is added after the shell %s lists nothing", async (_, end) => {
  const { answer, ...subject } = await holding();
  await write(subject, [null, "Hello"]);
  end(subject);
  answer(result(thread()));
  await settle();
  expect(subject.hosts.map(({ operation }) => operation)).toStrictEqual(["comments_list", "comments_start"]);
});

test("[HOST-6] a shell lists the threads of its page by the link of the viewer", async () => {
  const subject = await commenting();
  expect(subject.hosts).toStrictEqual([{ operation: "comments_list", input: { url: LINK }, requestId: "id-2" }]);
  expect(subject.screen().page?.comments.threads).toStrictEqual([{ thread: thread(), reply: { text: "", sending: false } }]);
});

test("[SHELL-8] every page of the threads is listed", async () => {
  const subject = shellSubject();
  subject.store.list = inTurn(result({ threads: [thread()], seq: 2, nextCursor: "next" }), listed(thread({ id: SECOND })));
  subject.shell.open();
  await settle();
  subject.frames[0]?.on({ kind: "comments", comments: 1 });
  await settle();
  expect(subject.hosts.map(({ input }) => input)).toStrictEqual([{ url: LINK }, { url: LINK, cursor: "next" }]);
  expect(threadsOf(subject)).toStrictEqual([FIRST, SECOND]);
});

test("[HOST-8] on new comments the threads are listed again", async () => {
  const subject = await commenting();
  await relist(subject, listed(thread(), thread({ id: SECOND })));
  expect(threadsOf(subject)).toStrictEqual([FIRST, SECOND]);
});

test("[SHELL-8] a list that was overtaken by another is dropped", async () => {
  const subject = await commenting();
  const late = gate<Answer>();
  subject.store.list = () => late.promise;
  subject.frames[0]?.on({ kind: "comments", comments: 3 });
  await relist(subject, listed(thread(), thread({ id: SECOND })));
  const before = subject.shows();
  late.open(listed());
  await settle();
  expect(subject.shows()).toBe(before);
  expect(threadsOf(subject)).toStrictEqual([FIRST, SECOND]);
});

test("[SHELL-8] a list that failed for now is asked again", async () => {
  const subject = await commenting();
  await relist(subject, failed("Unavailable"));
  subject.store.list = () => listed(thread({ id: SECOND }));
  expect(subject.waits.map(({ ms }) => ms)).toStrictEqual([1000]);
  subject.waits[0]?.end();
  await settle();
  expect(threadsOf(subject)).toStrictEqual([SECOND]);
});

test.each<[string, Answer]>([
  ["Internal.", failed("Internal")],
  ["The server sent an answer that cannot be read.", UNKNOWN],
  ["The server sent an answer that cannot be read.", result({ threads: "none" })],
])("[SHELL-8] threads that could not be listed stay, beside the problem %j, until a list succeeds", async (problem, answer) => {
  const subject = await commenting();
  await relist(subject, answer);
  expect(subject.screen().page?.comments).toMatchObject({ problem, threads: [{ thread: { id: FIRST } }] });
  await relist(subject, listed());
  expect(subject.screen().page?.comments).not.toHaveProperty("problem");
  expect(threadsOf(subject)).toStrictEqual([]);
});

test.each<[DraftTarget, string, object]>([
  [null, "comments_start", { body: "Hello" }],
  [FIRST, "comments_reply", { threadId: FIRST, body: "Hello" }],
])("[HOST-2] a draft for %s is sent by %s, emptied, and the threads listed again", async (...[target, operation, input]) => {
  const { answer, ...subject } = await holding();
  subject.shell.write(target, " Hello\n");
  expect(draftIn(subject.screen(), target)).toStrictEqual({ text: " Hello\n", sending: false });
  subject.shell.send(target);
  expect(draftIn(subject.screen(), target)).toStrictEqual({ text: " Hello\n", sending: true });
  expect(changes(subject)).toStrictEqual([[operation, { ...input, url: LINK, opId: "id-3" }]]);
  expect(subject.hosts).toHaveLength(2);
  answer(result(thread()));
  await settle();
  expect(draftIn(subject.screen(), target)).toStrictEqual({ text: "", sending: false });
  expect(subject.hosts.map(({ operation: asked }) => asked)).toStrictEqual(["comments_list", operation, "comments_list"]);
});

test("[SHELL-10] a thread is resolved, and the reply that was begun in it stays", async () => {
  const subject = await commenting();
  subject.shell.write(FIRST, "Wait");
  subject.shell.resolve(FIRST);
  expect(draftIn(subject.screen(), FIRST)).toStrictEqual({ text: "Wait", sending: true });
  await settle();
  expect(changes(subject)).toStrictEqual([["comments_resolve", { threadId: FIRST, url: LINK, opId: "id-3" }]]);
  expect(draftIn(subject.screen(), FIRST)).toStrictEqual({ text: "Wait", sending: false });
});

test.each(["", " \n"])("[SHELL-9] the draft %j is not sent", async (text) => {
  const subject = await commenting();
  await write(subject, [null, text]);
  expect(changes(subject)).toStrictEqual([]);
});

test("[SHELL-9] while a draft is sent it cannot be changed, sent again or resolved", async () => {
  const subject = await holding();
  await write(subject, [FIRST, "Once"]);
  await write(subject, [FIRST, "Twice"]);
  subject.shell.resolve(FIRST);
  expect(changes(subject)).toHaveLength(1);
  expect(draftIn(subject.screen(), FIRST)).toStrictEqual({ text: "Once", sending: true });
  await write(subject, [null, "Another draft is free"]);
  expect(changes(subject)).toHaveLength(2);
});

test("[SHELL-9] an answer that comes after the page was closed and opened again finds its draft", async () => {
  const { answer, ...subject } = await holding();
  await write(subject, [FIRST, "Hello"]);
  subject.frames[0]?.on({ kind: "closed", error: "Forbidden" });
  answer(failed("Forbidden"));
  await settle();
  expect(subject.screen()).toStrictEqual({ notice: "private" });
  subject.shell.open();
  await settle();
  expect(draftIn(subject.screen(), FIRST)).toStrictEqual({ text: "Hello", sending: false, problem: "Forbidden." });
});

test.each<[string, Answer]>([
  ["Unavailable.", failed("Unavailable")],
  ["LimitExceeded.", failed("LimitExceeded")],
  ["The server sent an answer that cannot be read.", UNKNOWN],
])("[SHELL-9] a draft that failed is kept with the problem %j", async (problem, answer) => {
  const subject = await failedToSend(null, answer);
  expect(draftIn(subject.screen(), null)).toStrictEqual({ text: "Hello", sending: false, problem });
  expect(subject.hosts).toHaveLength(2);
});

test("[REL-2] a draft that is sent again as it was has its first opId, under a new requestId", async () => {
  const subject = await failedToSend(null);
  subject.shell.send(null);
  expect(draftIn(subject.screen(), null)).toStrictEqual({ text: "Hello", sending: true });
  await settle();
  subject.shell.send(null);
  await settle();
  expect(opIds(subject)).toStrictEqual(["id-3", "id-3", "id-3"]);
  const ids = subject.hosts.map(({ requestId }: HostRequest) => requestId);
  expect(new Set(ids).size).toBe(ids.length);
});

test("[REL-3] a draft that was written on after it failed is a new request, and its problem is gone", async () => {
  const subject = await failedToSend(null);
  subject.shell.write(null, "Hello there");
  expect(draftIn(subject.screen(), null)).toStrictEqual({ text: "Hello there", sending: false });
  subject.shell.send(null);
  expect(areTwo(subject)).toBe(true);
});

test("[REL-2] a draft that was changed and changed back is the same request, whatever the space around it", async () => {
  const subject = await failedToSend(null);
  await write(subject, [null, "Hello there"]);
  await write(subject, [null, " Hello\n"]);
  expect(opIds(subject)).toStrictEqual(["id-3", expect.not.stringMatching("id-3"), "id-3"]);
});

test("[REL-2] a reply that failed is the same request after its thread was resolved", async () => {
  const subject = await failedToSend(FIRST);
  subject.store.change = () => result(thread());
  subject.shell.resolve(FIRST);
  await settle();
  subject.shell.send(FIRST);
  await settle();
  const [reply, resolved, again] = opIds(subject);
  expect([again === reply, resolved === reply]).toStrictEqual([true, false]);
});

test("[REL-2] resolving a thread is the same request after a reply was begun in it", async () => {
  const subject = await commenting();
  subject.store.change = () => failed("Unavailable");
  subject.shell.resolve(FIRST);
  await settle();
  subject.shell.write(FIRST, "Wait");
  subject.shell.resolve(FIRST);
  expect(areTwo(subject)).toBe(false);
});

test("[REL-3] resolving a thread after a reply in it failed is a new request", async () => {
  const subject = await failedToSend(FIRST);
  subject.shell.resolve(FIRST);
  expect(areTwo(subject)).toBe(true);
});

test("[SHELL-9] a draft that succeeded leaves no opId for the next", async () => {
  const subject = await commenting();
  await write(subject, [null, "Hello"]);
  await write(subject, [null, "Hello"]);
  expect(areTwo(subject)).toBe(true);
});

test("[REL-5] an opId the Store may have forgotten is not sent again: its outcome is unknown", async () => {
  const subject = await failedToSend(null);
  subject.clock.now += RETENTION_MS;
  subject.shell.send(null);
  await settle();
  expect(opIds(subject)).toStrictEqual(["id-3", "id-3"]);
  subject.clock.now += 1;
  subject.shell.send(null);
  await settle();
  expect(opIds(subject)).toHaveLength(2);
  const problem = "It is not known whether this was sent. Look for it above, and send it again if it is missing.";
  expect(draftIn(subject.screen(), null)).toStrictEqual({ text: "Hello", sending: false, problem });
  subject.shell.send(null);
  await settle();
  expect(opIds(subject).slice(0, 2)).not.toContain(opIds(subject)[2]);
  expect(opIds(subject)).toHaveLength(3);
});

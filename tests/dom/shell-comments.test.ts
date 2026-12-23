import { type Answer, type Entry, REACTIONS } from "@agentpages/protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CAPABILITY, failed, gate, heads, settle } from "../support/host.ts";
import { FIRST, listed, result, SECOND, thread } from "../support/shell.ts";
import { op } from "../support/store.ts";
import { A_UUID, ADDRESS, boxIn, button, changesOf, comment, discard, find, FRAME_ORIGIN, frameView, mounted, mountedAnonymously, pass, prepare, REPLY, START, textOf, type } from "../support/shell-dom.ts";

const CREATED = "2026-01-01T12:00:00.000Z";

const entry = (changed: Partial<Entry>): Entry => ({ id: FIRST, author: { id: "v1", name: "Ada" }, body: "Hi", createdAt: CREATED, ...changed });

const RESOLVED = thread({ id: SECOND, status: "resolved" });

beforeEach(prepare);

afterEach(discard);

test("[SHELL-8] the comments open and close by their button, which counts the threads that are open", async () => {
  await mounted({ list: listed(thread(), RESOLVED) });
  const toggle = button("Comments");
  expect([toggle.textContent, toggle.hidden, toggle.getAttribute("aria-expanded"), find("aside").hidden]).toStrictEqual(["Comments (1)", false, "false", true]);
  toggle.click();
  expect([toggle.getAttribute("aria-expanded"), find("aside").hidden]).toStrictEqual(["true", false]);
  expect(find(`#${String(toggle.getAttribute("aria-controls"))}`)).toBe(find("aside"));
  button("Close").click();
  expect(find("aside").hidden).toBe(true);
  expect(document.activeElement).toBe(toggle);
});

test("[SHELL-8] a page without open threads counts none", async () => {
  await mounted({ list: listed(RESOLVED) });
  expect(button("Comments").textContent).toBe("Comments");
});

test("[SHELL-8] a page without threads shows an empty list, which says so", async () => {
  await mounted({ list: listed() });
  expect(find("aside > ol").childNodes).toHaveLength(0);
});

test("[SHELL-8] a thread shows who wrote what and when, as text", async () => {
  const entries = [entry({ body: "<b>bold</b>" }), entry({ id: "2", author: null }), entry({ id: "3", author: { id: "v2" } })];
  await mounted({ list: listed(thread({ entries })) });
  const shown = [...document.querySelectorAll("li li")].map((item) => ["strong", "p"].map((part) => item.querySelector(part)?.textContent));
  expect(shown).toStrictEqual([["Ada", "<b>bold</b>"], ["Agent", "Hi"], ["Someone", "Hi"]]);
  const local = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(CREATED));
  expect([find("time").getAttribute("datetime"), textOf("time")]).toStrictEqual([CREATED, local]);
});

test("[SHELL-8] [PROSE-41] a thread shows the words it is on, and says when its block has none", async () => {
  const anchor = { collection: "body", id: "main" };
  await mounted({ list: listed(thread({ anchor, quote: "Friday", words: "Monday" }), thread({ id: SECOND, anchor, quote: "", words: "" })) });

  expect([...document.querySelectorAll("aside li blockquote")].map(({ textContent }) => textContent)).toStrictEqual(["Monday", "A block without words"]);
});

test("[SHELL-8] [COMMENTS-18] a detached thread shows the words it was on as removed, and a quote of an agent shows plainly", async () => {
  await mounted({ list: listed(thread({ anchor: { collection: "body", id: "main" }, quote: "Friday" }), thread({ id: SECOND, quote: "Monday" })) });

  expect([...document.querySelectorAll<HTMLElement>("aside li blockquote")].map(({ textContent, title, classList }) => [textContent, title, classList.contains("gone")])).toStrictEqual([
    ["Friday", "Its words were removed", true],
    ["Monday", "", false],
  ]);
});

/** The words and the class of an element that is shown, or null. */
const seenIn = (item: Element, selector: string): unknown[] | null => {
  const found = item.querySelector<HTMLElement>(selector);
  return found === null || found.hidden === true ? null : [found.textContent, found.className];
};

/** What each thread shows of itself: its quote, whether its words were removed, whether it went to the agent, and whether it can be reopened. */
const threadsShown = (): unknown[] =>
  [...document.querySelectorAll("aside > ol > li")].map((item) => ({
    quote: seenIn(item, ":scope > blockquote"),
    detached: seenIn(item, ":scope > em:nth-of-type(2)"),
    asked: seenIn(item, ":scope > em:nth-of-type(3)"),
    reopens: [...item.querySelectorAll("button")].some(({ textContent, hidden }) => textContent === "Reopen" && hidden !== true),
  }));

test("[SHELL-8] [SHELL-10] [COMMENTS-18] [COMMENTS-19] a thread shows its words or quote, says when its words were removed or it went to the agent, and can be reopened once resolved", async () => {
  const anchor = { collection: "body", id: "main" };
  const threads = [thread({ anchor, quote: "Friday", words: "Monday", to: "agent" }), thread({ id: SECOND, anchor, quote: "Friday", status: "resolved" }), thread({ id: op(3), quote: "Tuesday" }), thread({ id: op(4) })];
  await mounted({ list: listed(...threads) });

  expect(threadsShown()).toStrictEqual([
    { quote: ["Monday", ""], detached: null, asked: ["Sent to the agent", "asked"], reopens: false },
    { quote: ["Friday", "gone"], detached: ["Its words were removed", ""], asked: null, reopens: true },
    { quote: ["Tuesday", ""], detached: null, asked: null, reopens: false },
    { quote: null, detached: null, asked: null, reopens: false },
  ]);
});

test("[VIEW-10] a viewer who clicks the words of a thread chooses it, and it is brought into sight once", async () => {
  await mounted({ list: listed(thread({ quote: "Alpha" }), thread({ id: SECOND, quote: "Beta" })) });
  const seen: unknown[] = [];
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element, how) { seen.push([this.querySelector("blockquote")?.textContent, how]); });
  const beta = [...document.querySelectorAll<HTMLElement>("aside li blockquote")].at(-1);
  beta?.click();
  const once = [...seen];
  beta?.click();

  expect([...document.querySelectorAll("aside > ol > li")].map((item) => item.classList.contains("selected"))).toStrictEqual([false, true]);
  expect([once, seen]).toStrictEqual([[["Beta", { block: "nearest" }]], [["Beta", { block: "nearest" }]]]);
});

test("[SHELL-8] a thread that gets an entry keeps its element and the entries it had", async () => {
  const server = await mounted({ list: listed(thread({ entries: [entry({})] })) });
  const [first, form] = [find("li li"), find(REPLY)];
  server.list = listed(thread({ entries: [entry({}), entry({ id: SECOND })] }), RESOLVED);
  server.heads = heads({ comments: 3 });
  await pass();
  expect(find("li li")).toBe(first);
  expect(find(REPLY)).toBe(form);
  expect([...document.querySelectorAll("aside > ol > li")].map((item) => item.querySelectorAll("li").length)).toStrictEqual([2, 1]);
});

const resolveIn = (item: Element): HTMLElement | undefined => [...item.querySelectorAll("button")].find((each) => each.textContent === "Resolve");

test("[SHELL-10] only an open thread can be resolved, and a resolved one says it is", async () => {
  await mounted({ list: listed(thread(), RESOLVED) });
  const items = [...document.querySelectorAll("aside > ol > li")];
  expect(items.map((item) => item.querySelector("em")?.hidden)).toStrictEqual([true, false]);
  expect(textOf("em")).toBe("Resolved");
  expect(items.map((item) => resolveIn(item)?.hidden)).toStrictEqual([false, true]);
});

test("[HOST-2] a viewer starts a thread", async () => {
  const sent = gate<Answer>();
  const server = await mounted({ change: sent.promise });
  expect([boxIn(START).getAttribute("aria-label"), boxIn(START).placeholder, boxIn(START).rows]).toStrictEqual(["Add a comment", "Add a comment", 1]);
  await comment("Hello");
  const input = { url: ADDRESS, opId: A_UUID, body: "Hello" };
  expect(changesOf(server)).toStrictEqual([{ operation: "comments_start", input, requestId: A_UUID }]);
  expect([boxIn(START).readOnly, find(START).getAttribute("aria-busy")]).toStrictEqual([true, "true"]);
  sent.open(result(thread()));
  await settle();
  expect([boxIn(START).value, boxIn(START).readOnly, find(START).getAttribute("aria-busy")]).toStrictEqual(["", false, "false"]);
});

test("[HOST-6] a viewer answers a thread", async () => {
  const server = await mounted();
  expect([boxIn(REPLY).getAttribute("aria-label"), boxIn(REPLY).placeholder]).toStrictEqual(["Reply", "Reply"]);
  type(REPLY, "Yes");
  button("Reply", REPLY).click();
  await settle();
  expect(changesOf(server)).toMatchObject([{ operation: "comments_reply", input: { threadId: FIRST, body: "Yes" } }]);
  expect(boxIn(REPLY).value).toBe("");
});

test("[HOST-6] a viewer resolves a thread", async () => {
  const server = await mounted();
  button("Resolve", REPLY).click();
  await settle();
  expect(changesOf(server)).toMatchObject([{ operation: "comments_resolve", input: { threadId: FIRST } }]);
});

test("[COMMENTS-22] a viewer reopens a resolved thread", async () => {
  const server = await mounted({ list: listed(RESOLVED) });
  button("Reopen").click();
  await settle();
  expect(server.asked.map(({ body }) => body).filter(({ operation }) => operation === "comments_reopen")).toMatchObject([{ input: { threadId: SECOND } }]);
});

test("[SHELL-10] a viewer who resolved a thread by its button is at the thread, and any other stays where they are", async () => {
  const server = await mounted({ list: listed(thread(), thread({ id: SECOND })) });
  button("Comments").click();
  button("Resolve", REPLY).focus();
  server.list = listed(thread({ status: "resolved" }), thread({ id: SECOND }));
  button("Resolve", REPLY).click();
  await settle();
  expect(document.activeElement).toBe(find("aside > ol > li"));
  server.list = listed(thread({ status: "resolved" }), RESOLVED);
  server.heads = heads({ comments: 4 });
  boxIn(START).focus();
  await pass();
  expect(textOf("aside > ol > li:last-child em")).toBe("Resolved");
  expect(document.activeElement).toBe(boxIn(START));
});

test("[SHELL-10] a viewer at the button of a thread that stays open stays there", async () => {
  await mounted();
  button("Comments").click();
  button("Resolve", REPLY).focus();
  type(START, "Hello");
  expect(document.activeElement).toBe(button("Resolve", REPLY));
});

test("[SHELL-9] a box is required, and the browser never submits its form", async () => {
  await mounted();
  expect(boxIn(START).required).toBe(true);
  const submit = new Event("submit", { cancelable: true });
  find(START).dispatchEvent(submit);
  expect(submit.defaultPrevented).toBe(true);
});

test("[SHELL-9] a comment that failed says why beside its box, and so does a list", async () => {
  const server = await mounted({ change: failed("LimitExceeded") });
  await comment("Hello");
  expect([textOf(`${START} [role=alert]`), boxIn(START).value, textOf(`${REPLY} [role=alert]`)]).toStrictEqual(["LimitExceeded.", "Hello", ""]);
  server.list = failed("Internal");
  server.heads = heads({ comments: 3 });
  await pass();
  expect(textOf("aside > [role=alert]")).toBe("Internal.");
});

test("[REL-5] a comment is too old to send again by the clock of the browser", async () => {
  await mounted({ change: failed("Unavailable") });
  await comment("Hello");
  vi.setSystemTime(Date.now() + CAPABILITY.limits.opRetentionSeconds * 1000 + 1);
  button("Comment", START).click();
  expect(textOf(`${START} [role=alert]`)).toContain("It is not known whether this was sent.");
});

test("[COMMENTS-11] an anonymous viewer reads the threads and is told to sign in to comment", async () => {
  await mountedAnonymously();
  expect(textOf("li li p")).toBe("Is this right?");
  expect([find(START).hidden, find(REPLY).hidden]).toStrictEqual([true, true]);
  expect([textOf("aside > p:last-child"), find("aside > p:last-child").hidden]).toStrictEqual(["Sign in to comment.", false]);
});

test("[SHELL-9] a signed-in viewer can comment, and is not told to sign in", async () => {
  await mounted();
  expect([find(START).hidden, find(REPLY).hidden, find("aside > p:last-child").hidden]).toStrictEqual([false, false, true]);
});

test("[COMMENTS-19] the Ask the agent button checks the box and sends the comment to the agent", async () => {
  const server = await mounted();
  const ask = button("Ask the agent", START);
  expect(ask.title).toBe("Sends this, and asks the agent to act on it");
  type(START, "Please review");
  vi.spyOn(boxIn(START), "reportValidity").mockReturnValueOnce(false);
  ask.click();
  await settle();
  expect(changesOf(server)).toStrictEqual([]);
  ask.click();
  await settle();
  expect(changesOf(server)).toMatchObject([{ operation: "comments_start", input: { body: "Please review", to: "agent" } }]);
});

test("[COMMENTS-21] reactions show their counts and who gave them, and toggle on click", async () => {
  const reactions = [{ emoji: "👍" as const, by: [{ id: "v1", name: "Ada" }, null, { id: "v2" }] }];
  const server = await mounted({ list: listed(thread({ entries: [entry({ reactions })] })) });
  button("Comments").click();
  const given = button("👍 3", "aside .reactions");
  expect(given.title).toBe("Ada, Agent, Someone");
  const summary = find("aside .reactions details > summary");
  expect([summary.getAttribute("aria-label"), summary.textContent]).toStrictEqual(["React", "＋"]);
  expect([...find("aside .reactions").querySelectorAll("details button")].map(({ textContent }) => textContent)).toStrictEqual([...REACTIONS]);
  given.click();
  await settle();
  button("❤️", "aside .reactions details").click();
  await settle();
  const reacts = server.asked.map(({ body }) => body).filter(({ operation }) => operation === "comments_react");
  expect(reacts).toStrictEqual(
    ["👍", "❤️"].map((emoji) => ({ operation: "comments_react", input: { threadId: FIRST, entryId: FIRST, emoji, url: ADDRESS, opId: A_UUID }, requestId: A_UUID })),
  );
});

const tell = (view: ReturnType<typeof frameView>, [method, params]: [string, object]): void => {
  view.say({ jsonrpc: "2.0", method, params });
};

test("[VIEW-11] composing on chosen words shows the quote, focuses the box once, and drops back to the whole page", async () => {
  const server = await mounted();
  const view = frameView();
  const say = (method: string, params: object): void => {
    tell(view, [method, params]);
  };
  const [chosen, quote, drop] = [find(`${START} > .chosen`), find(`${START} > .chosen > blockquote`), button("On the whole page", `${START} > .chosen`)];
  expect(find(START).firstElementChild).toBe(chosen);
  expect([chosen.hidden, quote.textContent]).toStrictEqual([true, ""]);
  say("agentpages/comments/compose", { anchor: { chars: ["a.1", "a.4"] }, quote: "Friday" });
  expect([chosen.hidden, quote.textContent, document.activeElement]).toStrictEqual([false, "Friday", boxIn(START)]);
  drop.focus();
  say("agentpages/comments/compose", { anchor: { chars: ["a.1", "a.4"] }, quote: "Friday" });
  expect(document.activeElement).toBe(drop);
  say("agentpages/comments/compose", { anchor: { chars: ["a.1", "a.4"] }, quote: "" });
  expect([quote.textContent, document.activeElement]).toStrictEqual(["A block without words", boxIn(START)]);
  drop.focus();
  drop.click();
  expect([chosen.hidden, quote.textContent, document.activeElement]).toStrictEqual([true, "", drop]);
  await comment("Whole page");
  expect(changesOf(server)).toStrictEqual([{ operation: "comments_start", input: { body: "Whole page", url: ADDRESS, opId: A_UUID }, requestId: A_UUID }]);
});

test("[VIEW-10] [VIEW-12] the thread chosen in the view is the one marked, and the view is told of it", async () => {
  const first = thread({ anchor: { collection: "body", id: "t1" }, words: "Alpha" });
  await mounted({ list: listed(first, thread({ id: SECOND, anchor: { collection: "body", id: "t2" }, words: "Beta" })) });
  const view = frameView();
  const { posted } = view;
  tell(view, ["ui/notifications/initialized", {}]);
  await settle();
  expect(posted).toContainEqual([{ jsonrpc: "2.0", method: "agentpages/view/threads", params: { open: [FIRST, SECOND] } }, FRAME_ORIGIN]);
  tell(view, ["agentpages/comments/select", { threadId: SECOND }]);
  expect([...document.querySelectorAll("aside > ol > li")].map((item) => item.classList.contains("selected"))).toStrictEqual([false, true]);
  expect(posted.at(-1)).toStrictEqual([{ jsonrpc: "2.0", method: "agentpages/view/threads", params: { open: [FIRST, SECOND], selected: SECOND, tab: "t2" } }, FRAME_ORIGIN]);
});

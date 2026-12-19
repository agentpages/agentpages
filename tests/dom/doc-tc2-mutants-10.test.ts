import { expect, onTestFinished, test, vi } from "vitest";
import type { CallResult, Follower } from "@agentpages/client";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { type Commit, type DocTabData, type Document, MAIN, MAIN_NAME, type Op, TABS, type ViewerAccess } from "@agentpages/protocol";
import { manualTimers } from "../support/bridge.ts";
import { fakeLive } from "../support/fake-live.ts";

interface Harness {
  root: HTMLElement;
  editor: DocEditor;
  commits: Op[][];
  follower: Follower;
}

const OK_COMMIT: CallResult<Commit> = { ok: true, value: { seq: 1, at: "2026-10-03T12:00:00.000Z", by: { kind: "agent" }, opId: "op1", changes: [] } };
const BOX = { top: 100, bottom: 120, left: 0, right: 100, width: 100, height: 20, x: 0, y: 100, toJSON: () => ({}) };

const makeTab = (id: string, data: DocTabData): Document => ({
  updatedBy: { kind: "agent" },
  updatedAt: "2026-10-03T12:00:00.000Z",
  revision: 1,
  data: { ...data },
  id,
  collection: TABS,
});

const applyEcho = (follower: Follower, ops: readonly Op[]): void => {
  const changes = ops.map((item) => ({
    collection: item.collection,
    id: item.id,
    revision: 2,
    document: item.op === "put" ? { collection: item.collection, id: item.id, data: item.data, revision: 2, updatedAt: "2026-10-03T12:01:00.000Z", updatedBy: { kind: "agent" as const } } : null,
  }));
  follower.apply({ seq: 2, at: "2026-10-03T12:01:00.000Z", by: { kind: "agent" }, opId: "echo", changes }, true);
};

const buildHarness = (docs: Document[], { access = "write", echo = false }: { access?: ViewerAccess; echo?: boolean } = {}): Harness => {
  const root = document.createElement("div");
  document.body.append(root);
  const commits: Op[][] = [];
  let follower: Follower | undefined;
  const baseState = fakeLive(65_536).state;
  const state = {
    ...baseState,
    follow: (_spec: unknown, target: Follower) => {
      follower = target;
      target.reset(docs, 0);
      target.current(true);
      return () => {};
    },
    commit: ({ ops }: { ops: readonly Op[] }) => {
      commits.push([...ops]);
      if (echo && follower !== undefined) applyEcho(follower, ops);
      return Promise.resolve(OK_COMMIT);
    },
  };
  const editor = mountDocEditor(root, { scriptsOrigin: "https://scripts.example", state, timers: manualTimers(), random: () => 0.5, access, openLink: () => {}, first: MAIN });
  onTestFinished(() => { editor.close(); root.remove(); });
  if (follower === undefined) throw new Error("Follower missing");
  return { root, editor, commits, follower };
};

const queryEl = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new TypeError(`Missing: ${selector}`);
  return found;
};
const queryInput = (root: ParentNode, selector: string): HTMLInputElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLInputElement)) throw new TypeError(`Missing input: ${selector}`);
  return found;
};
const openMenuFor = (root: HTMLElement, name: string): HTMLElement => {
  queryEl(root, `button.tab-more[aria-label="Menu of ${name}"]`).click();
  return queryEl(root, '[role="menu"]');
};
const pickChoice = (root: HTMLElement, label: string): void => {
  queryEl(root, `[role="menu"] button[aria-label="${label}"]`).click();
};

const dropAt = (target: HTMLElement, clientY: number): MouseEvent => {
  const event = new MouseEvent("drop", { bubbles: true, cancelable: true, clientY });
  target.dispatchEvent(event);
  return event;
};

const dragStartEvent = (setData?: (type: string, value: string) => void): Event => {
  const event = new Event("dragstart", { bubbles: true });
  if (setData !== undefined) Object.defineProperty(event, "dataTransfer", { value: { setData } });
  return event;
};

test("[DOC-22] [DOC-23] renders nav, depths, current tab, write controls, and switches active tab", () => {
  const { root } = buildHarness([
    makeTab("p1", { name: "Parent", order: 2 }),
    makeTab("c1", { name: "Child", order: 1, parent: "p1" }),
    makeTab("gc1", { name: "Grand", order: 1, parent: "c1" }),
  ]);

  const nav = queryEl(root, "nav.tabs");
  expect([nav.getAttribute("aria-label"), nav.dataset.count, nav.firstElementChild?.tagName]).toStrictEqual(["Tabs", "4", "UL"]);
  expect(Array.from(nav.querySelectorAll<HTMLLIElement>("ul > li")).map((li) => [li.dataset.tab, li.getAttribute("style"), li.draggable])).toStrictEqual([
    [MAIN, "--depth: 0", true],
    ["p1", "--depth: 0", true],
    ["c1", "--depth: 1", true],
    ["gc1", "--depth: 2", true],
  ]);
  expect(Array.from(nav.querySelectorAll<HTMLButtonElement>("button.tab")).map((btn) => [btn.getAttribute("type"), btn.textContent, btn.getAttribute("aria-current")])).toStrictEqual([
    ["button", MAIN_NAME, "page"],
    ["button", "Parent", null],
    ["button", "Child", null],
    ["button", "Grand", null],
  ]);

  const more = queryEl(nav, 'button.tab-more[aria-label="Menu of Tab 1"]');
  expect([more.querySelector("span")?.textContent, more.hasAttribute("tabindex")]).toStrictEqual(["⋯", false]);
  const addBtn = queryEl(nav, "button.add-tab");
  expect([addBtn.getAttribute("aria-label"), addBtn.hasAttribute("tabindex"), addBtn.querySelector("svg path")?.getAttribute("d")]).toStrictEqual(["Add tab", false, expect.stringMatching(/^M/u)]);
  const menu = queryEl(root, 'div[role="menu"]');
  expect([menu.className, menu.getAttribute("aria-label"), menu.hidden]).toStrictEqual(["floating lines", "Tab", true]);

  queryEl(nav, 'li[data-tab="p1"] button.tab').click();
  expect(queryEl(nav, 'li[data-tab="p1"] button.tab').getAttribute("aria-current")).toBe("page");
  expect(queryEl(nav, `li[data-tab="${MAIN}"] button.tab`).getAttribute("aria-current")).toBeNull();
});

test("[DOC-22] read-only mode hides add button, menu triggers, drag, and double-click rename", () => {
  const { root } = buildHarness([makeTab("p1", { name: "Parent", order: 2 })], { access: "read" });
  expect(root.querySelector("button.add-tab")).toBeNull();
  expect(root.querySelector("button.tab-more")).toBeNull();
  const p1 = queryEl(root, 'li[data-tab="p1"]');
  expect([p1.draggable, p1.childNodes.length]).toStrictEqual([false, 1]);
  queryEl(root, 'li[data-tab="p1"] button.tab').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  expect(root.querySelector("input.tab-name")).toBeNull();
});

test("[DOC-22] adding a tab opens and selects rename input, and inline rename handles keys, blur, and detached blur", () => {
  const { root, commits } = buildHarness([makeTab("t1", { name: "Alpha", order: 2 })], { echo: true });
  const selectSpy = vi.spyOn(HTMLInputElement.prototype, "select");

  queryEl(root, "button.add-tab").click();
  expect(commits).toStrictEqual([[{ op: "put", collection: TABS, id: "nssss", data: { name: "Tab 3", order: 3 } }]]);
  expect(selectSpy).toHaveBeenCalledTimes(1);

  const addedInput = queryInput(root, 'li[data-tab="nssss"] input.tab-name');
  expect([addedInput.getAttribute("aria-label"), addedInput.getAttribute("maxlength"), addedInput.getAttribute("value")]).toStrictEqual(["Tab name", "100", "Tab 3"]);
  addedInput.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
  expect(root.querySelector("input.tab-name")).toBe(addedInput);

  addedInput.value = "Discarded";
  addedInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(root.querySelector("input.tab-name")).toBeNull();
  expect(queryEl(root, 'li[data-tab="nssss"] button.tab').getAttribute("aria-current")).toBe("page");
  addedInput.dispatchEvent(new FocusEvent("blur"));
  expect(commits).toHaveLength(1);

  queryEl(root, 'li[data-tab="t1"] button.tab').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  const blurInput = queryInput(root, 'li[data-tab="t1"] input.tab-name');
  blurInput.value = "Beta";
  blurInput.dispatchEvent(new FocusEvent("blur"));
  expect(root.querySelector("input.tab-name")).toBeNull();
  expect(commits[1]).toStrictEqual([{ op: "put", collection: TABS, id: "t1", data: { name: "Beta", order: 2 } }]);

  queryEl(root, 'li[data-tab="t1"] button.tab').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  const enterInput = queryInput(root, 'li[data-tab="t1"] input.tab-name');
  enterInput.value = "Gamma";
  enterInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  expect(root.querySelector("input.tab-name")).toBeNull();
  expect(commits[2]).toStrictEqual([{ op: "put", collection: TABS, id: "t1", data: { name: "Gamma", order: 2 } }]);
});

test("[DOC-22] tab menu renders icons, signs, focus, outside-click dismissal, and no-op guard", () => {
  const { root, commits } = buildHarness([makeTab("t1", { name: "One", order: 2 })]);

  const menu = openMenuFor(root, MAIN_NAME);
  expect([menu.hidden, menu.childNodes.length]).toStrictEqual([false, 5]);
  const choices = Array.from(menu.querySelectorAll<HTMLButtonElement>("button"));
  expect(choices.map((btn) => btn.getAttribute("aria-label"))).toStrictEqual(["Rename", "Move up", "Move down", "Put under the tab above", "Take out"]);
  expect(document.activeElement).toBe(choices[0]);
  expect(choices.slice(0, 3).map((btn) => btn.querySelector("svg path")?.getAttribute("d"))).toStrictEqual([expect.stringMatching(/^M/u), expect.stringMatching(/^M/u), expect.stringMatching(/^M/u)]);
  expect(choices.slice(3).map((btn) => btn.querySelector("span.sign")?.textContent)).toStrictEqual(["→", "←"]);

  choices[0]?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(menu.hidden).toBe(false);
  queryEl(root, "nav.tabs").dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(menu.hidden).toBe(false);
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(menu.hidden).toBe(true);

  openMenuFor(root, MAIN_NAME);
  pickChoice(root, "Move up");
  expect([menu.hidden, commits]).toStrictEqual([true, []]);
});

test("[DOC-22] [DOC-23] tab menu runs move, nest, unnest, and tolerates renaming a remotely deleted tab", () => {
  const { root, commits, follower } = buildHarness([
    makeTab("t1", { name: "One", order: 2 }),
    makeTab("t2", { name: "Two", order: 4 }),
    makeTab("c1", { name: "Sub", order: 1, parent: "t1" }),
  ]);

  const menu = openMenuFor(root, "Two");
  const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>("button"));
  expect([buttons.length, buttons[5]?.getAttribute("aria-label"), buttons[5]?.querySelector("svg path")?.getAttribute("d")]).toStrictEqual([6, "Delete tab", expect.stringMatching(/^M/u)]);
  pickChoice(root, "Move up");
  expect(menu.hidden).toBe(true);

  openMenuFor(root, "One");
  pickChoice(root, "Move down");
  openMenuFor(root, "One");
  pickChoice(root, "Put under the tab above");
  openMenuFor(root, "Sub");
  pickChoice(root, "Take out");
  expect(commits).toStrictEqual([
    [{ op: "put", collection: TABS, id: "t2", data: { name: "Two", order: 2 } }, { op: "put", collection: TABS, id: "t1", data: { name: "One", order: 4 } }],
    [{ op: "put", collection: TABS, id: "t1", data: { name: "One", order: 4 } }, { op: "put", collection: TABS, id: "t2", data: { name: "Two", order: 2 } }],
    [{ op: "put", collection: TABS, id: "t1", data: { name: "One", order: 2, parent: MAIN } }],
    [{ op: "put", collection: TABS, id: "c1", data: { name: "Sub", order: 3 } }],
  ]);

  openMenuFor(root, "Two");
  follower.apply({ seq: 3, at: "2026-10-03T12:02:00.000Z", by: { kind: "agent" }, opId: "rm", changes: [{ collection: TABS, id: "t2", revision: 3, document: null }] }, false);
  expect(queryEl(root, "nav.tabs").dataset.count).toBe("3");
  pickChoice(root, "Rename");
  expect([menu.hidden, root.querySelector("input.tab-name")]).toStrictEqual([true, null]);
});

test("[DOC-22] deleting non-current keeps active tab, deleting current returns to main, and toast undo restores", () => {
  const { root, commits } = buildHarness([makeTab("t1", { name: "Alpha", order: 2 }), makeTab("t2", { name: "Beta", order: 4 })]);

  queryEl(root, 'li[data-tab="t1"] button.tab').click();
  const menu = openMenuFor(root, "Beta");
  pickChoice(root, "Delete tab");
  expect(menu.hidden).toBe(true);
  expect(queryEl(root, 'li[data-tab="t1"] button.tab').getAttribute("aria-current")).toBe("page");

  const toast = queryEl(root, ".toast");
  const undoBtn = queryEl(toast, "button");
  expect([toast.hidden, queryEl(toast, "span").textContent, undoBtn.textContent]).toStrictEqual([false, "Deleted “Beta”.", "Undo"]);
  undoBtn.click();

  openMenuFor(root, "Alpha");
  pickChoice(root, "Delete tab");
  expect(queryEl(root, `li[data-tab="${MAIN}"] button.tab`).getAttribute("aria-current")).toBe("page");
  expect(queryEl(toast, "span").textContent).toBe("Deleted “Alpha”.");
  expect(commits).toStrictEqual([
    [{ op: "delete", collection: TABS, id: "t2" }],
    [{ op: "put", collection: TABS, id: "t2", data: { name: "Beta", order: 4 } }],
    [{ op: "delete", collection: TABS, id: "t1" }],
  ]);
});

test("[DOC-22] [DOC-23] drag and drop sets dataTransfer, guards dragover/drop, checks exact midpoint, and clears dragging", () => {
  const { root, commits } = buildHarness([makeTab("t1", { name: "One", order: 4 }), makeTab("t2", { name: "Two", order: 8 })]);
  const mainItem = queryEl(root, `li[data-tab="${MAIN}"]`);
  const item1 = queryEl(root, 'li[data-tab="t1"]');
  const item2 = queryEl(root, 'li[data-tab="t2"]');
  [mainItem, item1, item2].forEach((el) => { vi.spyOn(el, "getBoundingClientRect").mockReturnValue(BOX); });

  const idleOver = new Event("dragover", { bubbles: true, cancelable: true });
  item2.dispatchEvent(idleOver);
  expect([idleOver.defaultPrevented, dropAt(item2, 105).defaultPrevented]).toStrictEqual([false, false]);

  const setData = vi.fn<(kind: string, value: string) => void>();
  item1.dispatchEvent(dragStartEvent(setData));
  expect(setData).toHaveBeenCalledWith("text/plain", "One");
  const activeOver = new Event("dragover", { bubbles: true, cancelable: true });
  item2.dispatchEvent(activeOver);
  expect([activeOver.defaultPrevented, dropAt(item1, 105).defaultPrevented, commits]).toStrictEqual([true, false, []]);

  item2.dispatchEvent(dragStartEvent());
  expect([dropAt(item1, 110).defaultPrevented, dropAt(mainItem, 105).defaultPrevented]).toStrictEqual([true, false]);
  item1.dispatchEvent(dragStartEvent());
  expect(dropAt(mainItem, 115).defaultPrevented).toBe(true);
  mainItem.dispatchEvent(dragStartEvent());
  expect(dropAt(item2, 115).defaultPrevented).toBe(true);
  expect(commits).toStrictEqual([
    [{ op: "put", collection: TABS, id: "t2", data: { name: "Two", order: 2 } }],
    [{ op: "put", collection: TABS, id: "t1", data: { name: "One", order: 4 } }],
    [{ op: "put", collection: TABS, id: MAIN, data: { name: MAIN_NAME, order: 9 } }],
  ]);
});

test("[DOC-22] closing editor detaches outside listener, removes nav and menu, and closes active toast", () => {
  const { root, editor } = buildHarness([makeTab("t1", { name: "Alpha", order: 2 })]);

  openMenuFor(root, "Alpha");
  pickChoice(root, "Delete tab");
  const menu = openMenuFor(root, MAIN_NAME);
  const nav = queryEl(root, "nav.tabs");
  const toast = queryEl(root, ".toast");
  const navRemove = vi.spyOn(nav, "remove");
  const menuRemove = vi.spyOn(menu, "remove");

  expect([toast.hidden, menu.hidden]).toStrictEqual([false, false]);
  editor.close();
  expect([navRemove.mock.calls.length, menuRemove.mock.calls.length, toast.hidden]).toStrictEqual([1, 1, true]);
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(menu.hidden).toBe(false);
});

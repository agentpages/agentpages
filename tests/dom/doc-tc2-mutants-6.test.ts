import type { CallResult, Follower } from "@agentpages/client";
import { mountDocEditor } from "@agentpages/doc";
import { type Commit, type DocTabData, type Document, MAIN, MAIN_NAME, type Op, TABS } from "@agentpages/protocol";
import { expect, onTestFinished, test, vi } from "vitest";
import { manualTimers } from "../support/bridge.ts";
import { MAX_UPDATE_BYTES } from "../support/doc-editor.ts";
import { fakeLive } from "../support/fake-live.ts";

interface TabRig {
  element: HTMLElement;
  commits: Op[][];
  shelf: () => Follower;
}

const OK: CallResult<Commit> = {
  ok: true,
  value: { seq: 1, at: "2026-10-02T12:00:00.000Z", by: { kind: "agent" }, opId: "m1", changes: [] },
};

const tabDoc = (id: string, data: DocTabData): Document => ({
  collection: TABS,
  id,
  data: { ...data },
  revision: 1,
  updatedAt: "2026-10-02T12:00:00.000Z",
  updatedBy: { kind: "agent" },
});

const mountTabs = (docs: Document[], random: () => number = () => 0.5): TabRig => {
  const host = document.createElement("section");
  document.body.append(host);
  const commits: Op[][] = [];
  let watcher: Follower | undefined;
  const state = {
    ...fakeLive(MAX_UPDATE_BYTES).state,
    commit: ({ ops }: { ops: readonly Op[] }) => {
      commits.push([...ops]);
      return Promise.resolve(OK);
    },
    follow: (_spec: unknown, to: Follower) => {
      watcher = to;
      to.reset(docs, 0);
      to.current(true);
      return () => {};
    },
  };
  const mounted = mountDocEditor(host, { scriptsOrigin: "https://scripts.example", state, timers: manualTimers(), random, access: "write", openLink: () => {}, first: MAIN });
  onTestFinished(() => {
    mounted.close();
    host.remove();
  });
  return {
    element: host,
    commits,
    shelf: () => {
      if (watcher === undefined) throw new Error("Shelf missing");
      return watcher;
    },
  };
};

const openTabMenu = (root: HTMLElement, tabName: string): void => {
  const trigger = root.querySelector<HTMLButtonElement>(`button[aria-label="Menu of ${tabName}"]`);
  if (trigger === null) throw new Error(`Missing menu for ${tabName}`);
  trigger.click();
};

const clickMenuItem = (root: HTMLElement, label: string): void => {
  const item = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="menu"] button')).find((btn) => btn.textContent.includes(label));
  if (item === undefined) throw new Error(`Missing menu item ${label}`);
  item.click();
};

const chooseTabAction = (root: HTMLElement, { tab, action }: { tab: string; action: string }): void => {
  openTabMenu(root, tab);
  clickMenuItem(root, action);
};

const renameTab = (root: HTMLElement, { from, to }: { from: string; to: string }): void => {
  const btn = Array.from(root.querySelectorAll<HTMLButtonElement>("button.tab")).find((el) => el.textContent === from);
  if (btn === undefined) throw new Error(`Missing tab ${from}`);
  btn.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  const input = root.querySelector<HTMLInputElement>("input.tab-name");
  if (input === null) throw new Error("Missing tab name input");
  input.value = to;
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
};

const dragTab = (root: HTMLElement, { from, over, lower }: { from: string; over: string; lower: boolean }): void => {
  const source = root.querySelector<HTMLElement>(`li[data-tab="${from}"]`);
  const target = root.querySelector<HTMLElement>(`li[data-tab="${over}"]`);
  if (source === null || target === null) throw new Error(`Missing drag items ${from} -> ${over}`);
  vi.spyOn(target, "getBoundingClientRect").mockReturnValue({
    top: 100,
    bottom: 120,
    left: 0,
    right: 100,
    width: 100,
    height: 20,
    x: 0,
    y: 100,
    toJSON: () => ({}),
  });
  source.dispatchEvent(new Event("dragstart", { bubbles: true }));
  target.dispatchEvent(new MouseEvent("drop", { bubbles: true, cancelable: true, clientY: lower ? 115 : 105 }));
};

const remoteDelete = (shelf: Follower, id: string): void => {
  shelf.apply({
    seq: 9,
    at: "2026-10-02T12:05:00.000Z",
    by: { kind: "agent" },
    opId: `del-${id}`,
    changes: [{ collection: TABS, id, revision: 9, document: null }],
  }, false);
};

const collidingRandom = (): (() => number) => {
  const queue = [0, 0, 0, 0, 0];
  return () => queue.shift() ?? 0.5;
};

test("[DOC-22] adding a tab skips taken ids, names it Tab N+1, and places it after the last tab", () => {
  const rig = mountTabs([tabDoc("aaaaa", { name: "First", order: 2 }), tabDoc("t2", { name: "Second", order: 5 })], collidingRandom());

  rig.element.querySelector<HTMLButtonElement>("button.add-tab")?.click();

  expect(rig.commits).toStrictEqual([[{ op: "put", collection: TABS, id: "nssss", data: { name: "Tab 4", order: 6 } }]]);
});

test("[DOC-22] renaming tabs trims, truncates to 100 chars, defaults blank to Tab 1, and keeps order", () => {
  const rig = mountTabs([tabDoc("t1", { name: "Alpha", order: 3 })]);

  renameTab(rig.element, { from: MAIN_NAME, to: `  ${"x".repeat(105)}  ` });
  renameTab(rig.element, { from: "Alpha", to: "   " });

  expect(rig.commits).toStrictEqual([
    [{ op: "put", collection: TABS, id: MAIN, data: { name: "x".repeat(100), order: 0 } }],
    [{ op: "put", collection: TABS, id: "t1", data: { name: MAIN_NAME, order: 3 } }],
  ]);
});

test("[DOC-22] [DOC-23] dragging tabs reorders before first, between tabs, beside a nested tab, and to the end", () => {
  const rig = mountTabs([
    tabDoc(MAIN, { name: "Home", order: 4 }),
    tabDoc("p1", { name: "Parent", order: 8 }),
    tabDoc("c1", { name: "Child", order: 2, parent: "p1" }),
    tabDoc("t2", { name: "End", order: 12 }),
  ]);

  dragTab(rig.element, { from: "t2", over: MAIN, lower: false });
  dragTab(rig.element, { from: "t2", over: "p1", lower: false });
  dragTab(rig.element, { from: "t2", over: "c1", lower: false });
  dragTab(rig.element, { from: "c1", over: "t2", lower: true });
  dragTab(rig.element, { from: MAIN, over: "p1", lower: false });

  expect(rig.commits).toStrictEqual([
    [{ op: "put", collection: TABS, id: "t2", data: { name: "End", order: 3 } }],
    [{ op: "put", collection: TABS, id: "t2", data: { name: "End", order: 6 } }],
    [{ op: "put", collection: TABS, id: "t2", data: { name: "End", order: 5, parent: "p1" } }],
    [{ op: "put", collection: TABS, id: "c1", data: { name: "Child", order: 13 } }],
    [{ op: "put", collection: TABS, id: MAIN, data: { name: "Home", order: 7 } }],
  ]);
});

test("[DOC-22] [DOC-23] stepping moves a tab among its siblings, breaks equal-order ties, and ignores boundaries or removed tabs", () => {
  const rig = mountTabs([
    tabDoc("p1", { name: "Parent", order: 2 }),
    tabDoc("c1", { name: "C1", order: 1, parent: "p1" }),
    tabDoc("c2", { name: "C2", order: 3, parent: "p1" }),
    tabDoc("c3", { name: "C3", order: 5, parent: "p1" }),
    tabDoc("t1", { name: "TieA", order: 4 }),
    tabDoc("t2", { name: "TieB", order: 4 }),
  ]);

  chooseTabAction(rig.element, { tab: MAIN_NAME, action: "Move up" });
  chooseTabAction(rig.element, { tab: "C2", action: "Move down" });
  chooseTabAction(rig.element, { tab: "TieA", action: "Move down" });

  openTabMenu(rig.element, "C1");
  remoteDelete(rig.shelf(), "c1");
  clickMenuItem(rig.element, "Move up");

  expect(rig.commits).toStrictEqual([
    [
      { op: "put", collection: TABS, id: "c2", data: { name: "C2", order: 5, parent: "p1" } },
      { op: "put", collection: TABS, id: "c3", data: { name: "C3", order: 3, parent: "p1" } },
    ],
    [{ op: "put", collection: TABS, id: "t1", data: { name: "TieA", order: 4.5 } }],
  ]);
});

test("[DOC-22] [DOC-23] nesting, lifting, and deleting with undo commit the exact tab operations", () => {
  const rig = mountTabs([
    tabDoc("p1", { name: "P1", order: 2 }),
    tabDoc("c1", { name: "C1", order: 1, parent: "p1" }),
    tabDoc("gc1", { name: "GC1", order: 1, parent: "c1" }),
    tabDoc("p2", { name: "P2", order: 6 }),
  ]);

  chooseTabAction(rig.element, { tab: MAIN_NAME, action: "Put under the tab above" });
  chooseTabAction(rig.element, { tab: MAIN_NAME, action: "Take out" });
  chooseTabAction(rig.element, { tab: "P1", action: "Put under the tab above" });
  chooseTabAction(rig.element, { tab: "C1", action: "Take out" });
  chooseTabAction(rig.element, { tab: "GC1", action: "Take out" });
  chooseTabAction(rig.element, { tab: "P2", action: "Delete tab" });
  rig.element.querySelector<HTMLButtonElement>(".toast button")?.click();

  openTabMenu(rig.element, "C1");
  remoteDelete(rig.shelf(), "c1");
  clickMenuItem(rig.element, "Take out");

  expect(rig.commits).toStrictEqual([
    [{ op: "put", collection: TABS, id: "p1", data: { name: "P1", order: 2, parent: MAIN } }],
    [{ op: "put", collection: TABS, id: "c1", data: { name: "C1", order: 4 } }],
    [{ op: "put", collection: TABS, id: "gc1", data: { name: "GC1", order: 2, parent: "p1" } }],
    [{ op: "delete", collection: TABS, id: "p2" }],
    [{ op: "put", collection: TABS, id: "p2", data: { name: "P2", order: 6 } }],
  ]);
});

import { expect, onTestFinished, test, vi } from "vitest";
import type { CallResult, LiveHandle, State } from "@agentpages/client";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { BODY, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { type Commit, MAIN, type Revision, type ViewerAccess } from "@agentpages/protocol";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { manualTimers } from "../support/bridge.ts";

interface HistorySpy {
  liveCalls: Array<{ collection: string; id: string }>;
  historyOpts: Array<{ limit?: number } | undefined>;
  commits: Array<Parameters<State["commit"]>[0]>;
  historyReply: CallResult<{ revisions: Revision[] }>;
  commitReply: CallResult<Commit>;
  states: Record<number, Uint8Array | null>;
}

const OK_COMMIT: CallResult<Commit> = {
  ok: true,
  value: { seq: 1, at: "2026-10-01T12:00:00.000Z", by: { kind: "agent" }, opId: "h1", changes: [] },
};

const CONFLICT_COMMIT: CallResult<Commit> = { ok: false, fault: { kind: "timeout" } };

const HISTORY_FAIL: CallResult<{ revisions: Revision[] }> = { ok: false, fault: { kind: "timeout" } };

const REVS: Revision[] = [
  { revision: 2, at: "2026-10-01T12:00:00.000Z", by: { kind: "agent" }, deleted: false },
  { revision: 1, at: "2026-10-01T10:00:00.000Z", by: { kind: "agent" }, deleted: false },
];

const bytesOf = (word: string): Uint8Array => {
  const doc = new Y.Doc();
  const empty = schema.node("doc", null, [schema.node("textblock", { id: "b1" })]);
  const tr = new Transform(empty).replaceWith(0, empty.content.size, schema.node("textblock", { id: "b1" }, [schema.text(word)]));
  doc.transact(() => {
    stepsWritten(doc.getText(TEXT), [[tr], { most: Infinity }]);
  });
  return Y.encodeStateAsUpdate(doc);
};

const flushMicrotasks = async (): Promise<void> => {
  await new Promise<void>((done) => {
    setTimeout(done, 0);
  });
};

const queryEl = (root: ParentNode, selector: string): HTMLElement => {
  const node = root.querySelector(selector);
  if (!(node instanceof HTMLElement)) throw new TypeError(`Expected element: ${selector}`);
  return node;
};

const makeLive = (spy: HistorySpy) => (target: { collection: string; id: string }): LiveHandle => {
  spy.liveCalls.push(target);
  return {
    follow: (to) => {
      to.reset(bytesOf("NowText"));
      to.current(true);
      return () => {};
    },
    merge: () => Promise.resolve(OK_COMMIT),
    history: (options) => {
      spy.historyOpts.push(options);
      return Promise.resolve(spy.historyReply);
    },
    at: (revision = 0) => Promise.resolve({ ok: true, value: spy.states[revision] ?? null }),
  };
};

const setupHistory = (access: ViewerAccess): { element: HTMLElement; editor: DocEditor; spy: HistorySpy } => {
  const element = document.createElement("section");
  document.body.append(element);
  const spy: HistorySpy = {
    liveCalls: [],
    historyOpts: [],
    commits: [],
    historyReply: { ok: true, value: { revisions: REVS } },
    commitReply: OK_COMMIT,
    states: { 2: bytesOf("NowText"), 1: bytesOf("OldText") },
  };
  const state: State = {
    watchUnsent: (notify) => { notify(0, true); return () => {}; },
    limits: { models: [], liveChanges: true, maxOpsPerCommit: 10, maxUpdateBytes: 65_536, maxLiveBytes: 1_000_000, maxDocumentBytes: 1024 },
    get: () => Promise.reject(new Error("unused")),
    list: () => Promise.reject(new Error("unused")),
    commit: (input) => { spy.commits.push(input); return Promise.resolve(spy.commitReply); },
    follow: (_spec, to) => { to.reset([], 0); to.current(true); return () => {}; },
    live: makeLive(spy),
  };
  const editor = mountDocEditor(element, { scriptsOrigin: "https://scripts.example", state, timers: manualTimers(), random: () => 0.4, access, openLink: () => {}, first: MAIN });
  onTestFinished(() => {
    editor.close();
    element.remove();
  });
  return { element, editor, spy };
};

test("[DOC-85] version history opens, toggles, reports load failure and empty list, and cleans up on close", async () => {
  const { element, editor, spy } = setupHistory("write");
  const button = queryEl(element, ".history-button");
  const aside = queryEl(element, "aside.history");

  expect(button.getAttribute("tabindex")).toBeNull();
  expect(button.textContent).toBe("↺");
  expect(aside.getAttribute("aria-label")).toBe("Version history");
  expect(aside.getAttribute("hidden")).toBe("");
  expect(queryEl(aside, 'button[aria-label="Close history"]').textContent).toBe("×");
  expect(queryEl(aside, "h2").textContent).toBe("Version history");
  expect(aside.hidden).toBe(true);

  spy.historyReply = { ok: true, value: { revisions: [] } };
  button.click();
  await flushMicrotasks();
  expect(aside.hidden).toBe(false);
  expect(spy.historyOpts).toStrictEqual([{ limit: 100 }]);
  expect(spy.liveCalls.at(-1)).toStrictEqual({ collection: BODY, id: MAIN });
  const message = queryEl(aside, ".preview p");
  expect(message.getAttribute("aria-live")).toBe("polite");
  expect(message.textContent).toBe("Pick a version to see it.");

  button.click();
  await flushMicrotasks();
  expect(aside.hidden).toBe(true);
  expect(spy.historyOpts).toHaveLength(1);

  spy.historyReply = HISTORY_FAIL;
  button.click();
  await flushMicrotasks();
  expect(queryEl(aside, ".preview p").textContent).toBe("The versions cannot be read now.");

  queryEl(aside, 'button[aria-label="Close history"]').click();
  expect(aside.hidden).toBe(true);

  const removeButton = vi.spyOn(button, "remove");
  const removeAside = vi.spyOn(aside, "remove");
  editor.close();
  expect([removeButton.mock.calls.length, removeAside.mock.calls.length]).toStrictEqual([1, 1]);
});

test("[DOC-85] version history hides restore on current or read-only views and restores or reloads on conflict", async () => {
  const readOnly = setupHistory("read");
  queryEl(readOnly.element, ".history-button").click();
  await flushMicrotasks();
  const readButtons = Array.from(readOnly.element.querySelectorAll<HTMLButtonElement>(".version"));
  readButtons[1]?.click();
  await flushMicrotasks();
  expect(queryEl(readOnly.element, ".preview").childNodes).toHaveLength(1);

  const writable = setupHistory("write");
  const aside = queryEl(writable.element, "aside.history");
  queryEl(writable.element, ".history-button").click();
  await flushMicrotasks();

  const buttons = Array.from(writable.element.querySelectorAll<HTMLButtonElement>(".version"));
  expect(buttons[0]?.getAttribute("type")).toBe("button");

  buttons[0]?.click();
  await flushMicrotasks();
  expect(queryEl(aside, ".preview").childNodes).toHaveLength(1);

  buttons[1]?.click();
  await flushMicrotasks();
  expect(writable.spy.liveCalls.at(-1)).toStrictEqual({ collection: BODY, id: MAIN });
  const restoreBtn = queryEl(aside, ".preview button");
  expect(restoreBtn.textContent).toContain("Restore this version");
  expect(restoreBtn.querySelector("svg path")?.getAttribute("d")).toMatch(/^M/u);

  writable.spy.commitReply = CONFLICT_COMMIT;
  restoreBtn.click();
  await flushMicrotasks();
  expect(writable.spy.commits.pop()).toStrictEqual({
    scope: "page",
    ops: [{ op: "restore", collection: BODY, id: MAIN, revision: 1, ifRevision: 2 }],
  });
  expect(aside.hidden).toBe(false);
  expect(queryEl(aside, ".preview p").textContent).toBe("Someone changed the tab since. Here are its versions as they are now.");

  writable.spy.commitReply = OK_COMMIT;
  Array.from(writable.element.querySelectorAll<HTMLButtonElement>(".version"))[1]?.click();
  await flushMicrotasks();
  queryEl(aside, ".preview button").click();
  await flushMicrotasks();
  expect(aside.hidden).toBe(true);
});

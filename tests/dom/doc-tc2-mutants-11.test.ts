import { expect, onTestFinished, test, vi } from "vitest";
import type { CallResult, Identity, LiveFollower, State } from "@agentpages/client";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { schema, stepsWritten, TEXT } from "@agentpages/prose";
import { type Commit, type Document, ENUMS, MAIN, type Op, PEOPLE, TABS, type Viewer } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { manualTimers } from "../support/bridge.ts";

interface SlashHarness {
  root: HTMLElement;
  editor: DocEditor;
  commits: Op[][];
}

const COMMIT_RES: CallResult<Commit> = {
  ok: true,
  value: { changes: [], opId: "sl1", by: { kind: "agent" }, at: "2026-03-05T12:00:00.000Z", seq: 1 },
};

const emptyBody = (): Uint8Array => {
  const ydoc = new Y.Doc();
  const tr = new Transform(schema.node("doc", null, [schema.node("textblock", { id: "s1" })])).insert(1, schema.text("Hi"));
  ydoc.transact(() => { stepsWritten(ydoc.getText(TEXT), [[tr], { most: 500_000 }]); });
  return Y.encodeStateAsUpdate(ydoc);
};

const unusedCall = (): Promise<never> => Promise.reject(new Error("unused"));

const mountSlash = async (opts: { docs?: Document[]; viewer?: Viewer } = {}): Promise<SlashHarness> => {
  const root = document.createElement("section");
  document.body.append(root);
  const commits: Op[][] = [];
  const bytes = emptyBody();
  let liveFollower: LiveFollower | undefined;
  const state: State = {
    live: () => ({
      at: unusedCall,
      history: unusedCall,
      merge: () => Promise.resolve(COMMIT_RES),
      follow: (to) => { liveFollower = to; return () => {}; },
    }),
    follow: (_spec, to) => { to.reset(opts.docs ?? [], 0); to.current(true); return () => {}; },
    commit: ({ ops }) => { commits.push([...ops]); return Promise.resolve(COMMIT_RES); },
    limits: { maxUpdateBytes: 65_536, maxDocumentBytes: 1024, maxLiveBytes: 1_000_000, maxOpsPerCommit: 10, liveChanges: true, models: [] },
    get: unusedCall,
    watchUnsent: (notify) => { notify(0, true); return () => {}; },
    list: unusedCall,
  };
  const identity: Identity | undefined = opts.viewer === undefined ? undefined : { get: () => Promise.resolve({ ok: true, value: opts.viewer ?? null }) };
  let tick = 0;
  const random = (): number => { tick += 1; return (tick * 0.17) % 1; };
  const editor = mountDocEditor(root, { scriptsOrigin: "https://scripts.example",
    ...(identity === undefined ? {} : { identity }),
    first: MAIN,
    openLink: () => {},
    access: "write",
    random,
    timers: manualTimers(),
    state,
  });
  onTestFinished(() => { editor.close(); root.remove(); });
  liveFollower?.reset(bytes);
  liveFollower?.current(true);
  await new Promise<void>((done) => { setTimeout(done, 0); });
  return { root, editor, commits };
};

const openSlash = (editor: DocEditor, query: string): HTMLElement => {
  editor.view.focus();
  const end = editor.view.state.doc.content.size - 1;
  const tr = editor.view.state.tr.insertText(` /${query}`, end);
  editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, end + 2 + query.length)));
  const menu = editor.view.dom.parentElement?.querySelector<HTMLElement>('[role="listbox"][aria-label="Insert"]');
  if (menu === null || menu === undefined) throw new Error("Missing slash menu");
  return menu;
};

const slashButtons = (menu: HTMLElement): HTMLButtonElement[] => Array.from(menu.querySelectorAll<HTMLButtonElement>("button"));

const slashChoice = (menu: HTMLElement, label: string): HTMLButtonElement => {
  const btn = slashButtons(menu).find((one) => one.textContent.includes(label));
  if (btn === undefined) throw new Error(`Missing slash choice: ${label}`);
  return btn;
};

const chipEl = (root: HTMLElement, kind: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(`span[data-chip="${kind}"]`);
  if (found === null) throw new Error(`Missing chip: ${kind}`);
  return found;
};

const menuHidden = (root: HTMLElement): boolean => root.querySelector<HTMLElement>(".chip-menu")?.hidden === true;

test("[DOC-36] [DOC-38] slash menu inserts Date with padded local date and Link to tab with first tab id", async () => {
  vi.useFakeTimers({ now: new Date(2026, 2, 5, 10, 0, 0), toFake: ["Date"] });
  onTestFinished(() => { vi.useRealTimers(); });

  const firstTab: Document = {
    collection: TABS,
    id: "t0",
    data: { name: "First", order: -1 },
    revision: 1,
    updatedAt: "2026-03-05T10:00:00.000Z",
    updatedBy: { kind: "agent" },
  };
  const { root, editor } = await mountSlash({ docs: [firstTab] });

  const dateBtn = slashChoice(openSlash(editor, "calendar"), "Date");
  expect(dateBtn.querySelector(".sign")?.textContent).toBe("▦");
  dateBtn.click();
  expect([chipEl(root, "date").dataset.day, menuHidden(root)]).toStrictEqual(["2026-03-05", false]);

  const tabBtn = slashChoice(openSlash(editor, "page"), "Link to tab");
  expect(tabBtn.querySelector("svg path")?.getAttribute("d")).toMatch(/^M/u);
  tabBtn.click();
  expect([chipEl(root, "tab").dataset.tab, menuHidden(root)]).toStrictEqual(["t0", false]);
});

test("[DOC-37] slash menu Mention skips when empty, falls back to first person, and prefers viewer", async () => {
  const empty = await mountSlash();
  const emptyBtn = slashChoice(openSlash(empty.editor, "someone"), "Mention");
  expect(emptyBtn.querySelector(".sign")?.textContent).toBe("@");
  emptyBtn.click();
  expect([empty.root.querySelector('span[data-chip="mention"]'), menuHidden(empty.root)]).toStrictEqual([null, true]);

  const person: Document = {
    collection: PEOPLE,
    id: "p1",
    data: { name: "Ann" },
    revision: 1,
    updatedAt: "2026-03-05T10:00:00.000Z",
    updatedBy: { kind: "viewer", id: "p1" },
  };
  const withPerson = await mountSlash({ docs: [person] });
  slashChoice(openSlash(withPerson.editor, "people"), "Mention").click();
  expect([chipEl(withPerson.root, "mention").dataset.id, menuHidden(withPerson.root)]).toStrictEqual(["p1", false]);

  const withViewer = await mountSlash({ docs: [person], viewer: { id: "v1", name: "You" } });
  slashChoice(openSlash(withViewer.editor, "person"), "Mention").click();
  expect(chipEl(withViewer.root, "mention").dataset.id).toBe("v1");
});

test("[DOC-38] [DOC-39] slash menu Dropdown creates default Status list when none exists and reuses existing list", async () => {
  const fresh = await mountSlash();
  const dropBtn = slashChoice(openSlash(fresh.editor, "status"), "Dropdown");
  expect(dropBtn.querySelector(".sign")?.textContent).toBe("▾");
  dropBtn.click();
  const created = fresh.commits[0]?.[0];
  const pickChip = chipEl(fresh.root, "pick");
  expect(created).toStrictEqual({
    op: "put",
    collection: ENUMS,
    id: pickChip.dataset.enum,
    data: {
      name: "Status",
      options: [{ id: "todo", name: "To do" }, { id: "doing", name: "Doing", color: "yellow" }, { id: "done", name: "Done", color: "green" }],
    },
  });
  expect([pickChip.dataset.enum, pickChip.dataset.option, menuHidden(fresh.root)]).toStrictEqual([expect.stringMatching(/^[a-z0-9]+$/u), "", false]);

  const existingEnum: Document = {
    collection: ENUMS,
    id: "prio",
    data: { name: "Priority", options: [{ id: "hi", name: "High" }] },
    revision: 1,
    updatedAt: "2026-03-05T10:00:00.000Z",
    updatedBy: { kind: "agent" },
  };
  const reused = await mountSlash({ docs: [existingEnum] });
  slashChoice(openSlash(reused.editor, "choice"), "Dropdown").click();
  expect([reused.commits, chipEl(reused.root, "pick").dataset.enum]).toStrictEqual([[], "prio"]);
});

import type { CallResult, Follower, Identity, LiveFollower, State } from "@agentpages/client";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { freshId, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { type Commit, DOC_COLORS, type Document, ENUMS, MAIN, type Op, PEOPLE, TABS, type Viewer } from "@agentpages/protocol";
import * as Y from "yjs";
import { expect, onTestFinished, test } from "vitest";
import { manualTimers } from "../support/bridge.ts";
import { DOMSerializer, type Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";

interface ChipItem { kind: string; attrs: Record<string, unknown> }
interface Setup { docs: Document[]; chips: ChipItem[]; viewer?: Viewer }
interface Session { element: HTMLElement; editor: DocEditor; commits: Op[][]; followers: Map<string, LiveFollower> }

const LIMITS = { models: [], liveChanges: true, maxOpsPerCommit: 10, maxUpdateBytes: 20_000, maxLiveBytes: 1_000_000, maxDocumentBytes: 1024 };
const OK: CallResult<Commit> = { ok: true, value: { seq: 1, at: "2026-09-29T12:00:00.000Z", by: { kind: "agent" }, opId: "op", changes: [] } };
const unused = (): never => { throw new Error("Unexpected"); };

const stepped = (): (() => number) => {
  let tick = 0;
  return () => { tick += 1; return (tick * 0.13) % 1; };
};

const docOf = (collection: string, info: { id: string; data: Record<string, unknown>; by?: Document["updatedBy"] }): Document => ({
  collection, id: info.id, data: info.data, revision: 1, updatedAt: "2026-09-29T12:00:00.000Z", updatedBy: info.by ?? { kind: "agent" },
});

const encodeChips = (chips: ChipItem[]): Uint8Array => {
  const yjs = new Y.Doc();
  const block: Node = schema.node("textblock", { id: "b1" }, chips.map(({ kind, attrs }) => schema.node(kind, attrs)));
  const empty = schema.node("doc", null, [schema.node("textblock", { id: "b1" })]);
  const tr = new Transform(empty).replaceWith(0, empty.content.size, block);
  yjs.transact(() => { stepsWritten(yjs.getText(TEXT), [[tr], { most: Infinity }]); });
  return Y.encodeStateAsUpdate(yjs);
};

const rowAt = (rows: HTMLElement[], index: number): HTMLElement => {
  const row = rows[index];
  if (row === undefined) throw new Error(`Missing row ${String(index)}`);
  return row;
};

const settle = async (): Promise<void> => {
  await new Promise<void>((done) => { queueMicrotask(() => { queueMicrotask(done); }); });
};

const createState = (docs: Document[], bag: { commits: Op[][]; followers: Map<string, LiveFollower> }): State => ({
  watchUnsent: (notify) => { notify(0, true); return () => {}; },
  limits: LIMITS,
  get: unused,
  list: unused,
  commit: ({ ops }) => { bag.commits.push([...ops]); return Promise.resolve(OK); },
  follow: (_spec, to: Follower) => { to.reset(docs, 0); to.current(true); return () => {}; },
  live: ({ id }) => ({ follow: (to) => { bag.followers.set(id, to); return () => {}; }, merge: () => Promise.resolve(OK), history: unused, at: unused }),
});

const openEditor = async (setup: Setup): Promise<Session> => {
  const element = document.createElement("main");
  document.body.append(element);
  const commits: Op[][] = [];
  const followers = new Map<string, LiveFollower>();
  const identity: Identity | undefined = setup.viewer === undefined ? undefined : { get: () => Promise.resolve({ ok: true, value: setup.viewer ?? { id: "" } }) };
  let arm = false;
  const seq = stepped();
  const editor = mountDocEditor(element, { scriptsOrigin: "https://scripts.example",
    state: createState(setup.docs, { commits, followers }), timers: manualTimers(), random: () => (arm ? seq() : 0.7),
    access: "write", openLink: () => {}, first: MAIN, ...(identity === undefined ? {} : { identity }),
  });
  onTestFinished(() => { editor.close(); element.remove(); });
  await settle();
  followers.get(MAIN)?.reset(encodeChips(setup.chips));
  followers.get(MAIN)?.current(true);
  await settle();
  arm = true;
  return { element, editor, commits, followers };
};

const mustFind = <T extends Element>(node: T | null, selector: string): T => {
  if (node === null) throw new Error(`Not found: ${selector}`);
  return node;
};
const el = (root: ParentNode, selector: string): HTMLElement => mustFind(root.querySelector<HTMLElement>(selector), selector);
const inputEl = (root: ParentNode, selector: string): HTMLInputElement => mustFind(root.querySelector<HTMLInputElement>(selector), selector);
const selectEl = (root: ParentNode, selector: string): HTMLSelectElement => mustFind(root.querySelector<HTMLSelectElement>(selector), selector);
const menuBtn = (menu: HTMLElement, label: string): HTMLButtonElement => mustFind(menu.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`), label);

const openChipMenu = ({ element, editor }: Session, selector: string): HTMLElement => {
  const target = el(element, selector);
  const pos = editor.view.posAtDOM(target, 0);
  const event = new MouseEvent("click", { bubbles: true });
  Object.defineProperty(event, "target", { value: target });
  editor.view.someProp("handleClick", (handle) => handle(editor.view, pos, event));
  return el(element, ".chip-menu");
};

const btnInfo = (menu: HTMLElement): { label: string | null; sign: string | null; pressed: string | null; tint: string | undefined }[] =>
  Array.from(menu.querySelectorAll<HTMLButtonElement>("button"), (button) => ({
    label: button.getAttribute("aria-label"), sign: button.querySelector(".sign")?.textContent ?? null, pressed: button.getAttribute("aria-pressed"), tint: button.dataset.tint,
  }));

const svgPath = (button: Element): string => {
  const path = button.querySelector("svg path");
  if (path === null) throw new Error("Missing svg path");
  return path.getAttribute("d") ?? "";
};

const PEOPLE_DOCS = [docOf(PEOPLE, { id: "p1", data: { name: "Ann" }, by: { kind: "viewer", id: "p1" } }), docOf(PEOPLE, { id: "p2", data: { name: "Bob" }, by: { kind: "viewer", id: "p2" } })];
const COLLIDING = freshId(new Set(), stepped());
const ENUM_DOCS = [
  docOf(ENUMS, { id: "priority", data: { name: "Priority", options: [{ id: "low", name: "Low" }] } }),
  docOf(ENUMS, { id: "status", data: { name: "Status", options: [{ id: COLLIDING, name: "To do" }, { id: "done", name: "Done", color: "green" }] } }),
];
const TAB_DOCS = [docOf(TABS, { id: "first", data: { name: "Notes", order: 1 } }), docOf(TABS, { id: "second", data: { name: "Budget", order: 2 } })];

test("[DOC-36] [DOC-37] [DOC-38] [DOC-24] schema toDOM serializes data-chip for every chip kind and omits tint when uncolored", async () => {
  const chips: ChipItem[] = [
    { kind: "date", attrs: { day: "2026-09-29" } },
    { kind: "mention", attrs: { id: "p1" } },
    { kind: "pick", attrs: { enum: "status", option: COLLIDING } },
    { kind: "tab", attrs: { tab: "second" } },
  ];
  const { element, editor } = await openEditor({ docs: [...PEOPLE_DOCS, ...ENUM_DOCS, ...TAB_DOCS], chips });
  const dom = DOMSerializer.fromSchema(editor.view.state.schema).serializeFragment(editor.view.state.doc.content);
  const serialized = Array.from(dom.querySelectorAll<HTMLElement>("span"), ({ dataset }) => ({
    chip: dataset.chip, day: dataset.day, id: dataset.id, enum: dataset.enum, option: dataset.option, tab: dataset.tab,
  }));
  expect(serialized).toStrictEqual([
    { chip: "date", day: "2026-09-29", id: undefined, enum: undefined, option: undefined, tab: undefined },
    { chip: "mention", day: undefined, id: "p1", enum: undefined, option: undefined, tab: undefined },
    { chip: "pick", day: undefined, id: undefined, enum: "status", option: COLLIDING, tab: undefined },
    { chip: "tab", day: undefined, id: undefined, enum: undefined, option: undefined, tab: "second" },
  ]);
  expect(Object.hasOwn(el(element, 'span[data-chip="pick"]').dataset, "tint")).toBe(false);
});

test("[DOC-36] date chip menu renders a date input and applies only valid dates", async () => {
  const session = await openEditor({ docs: [], chips: [{ kind: "date", attrs: { day: "2026-09-29" } }] });
  const menu = openChipMenu(session, 'span[data-chip="date"]');
  expect(menu.children).toHaveLength(1);
  const input = inputEl(menu, "input");
  expect([input.tagName, input.getAttribute("type"), input.getAttribute("aria-label"), input.value]).toStrictEqual(["INPUT", "date", "Date", "2026-09-29"]);

  for (const nextDay of ["2026-10-15", ""]) {
    input.value = nextDay;
    input.dispatchEvent(new Event("change"));
    expect(el(session.element, 'span[data-chip="date"]').dataset.day).toBe("2026-10-15");
  }
});

test("[DOC-37] mention chip menu lists people without viewer, switches person, closes menu, and focuses editor", async () => {
  const session = await openEditor({ docs: PEOPLE_DOCS, chips: [{ kind: "mention", attrs: { id: "p2" } }] });
  const menu = openChipMenu(session, 'span[data-chip="mention"]');
  expect(btnInfo(menu)).toStrictEqual([
    { label: "Ann", sign: "@", pressed: "false", tint: undefined },
    { label: "Bob", sign: "@", pressed: "true", tint: undefined },
  ]);
  const ann = menuBtn(menu, "Ann");
  ann.focus();
  ann.click();
  expect(el(session.element, 'span[data-chip="mention"]').dataset.id).toBe("p1");
  expect(menu.hidden).toBe(true);
  expect(document.activeElement).toBe(el(session.element, ".ProseMirror"));
});

test("[DOC-37] mention chip menu prepends an unknown viewer with name or Me and avoids duplicating a known viewer", async () => {
  const first = await openEditor({ docs: PEOPLE_DOCS, viewer: { id: "me", name: "Kunal" }, chips: [{ kind: "mention", attrs: { id: "me" } }] });
  expect(btnInfo(openChipMenu(first, 'span[data-chip="mention"]')).map(({ label, pressed }) => ({ label, pressed }))).toStrictEqual([
    { label: "Kunal (you)", pressed: "true" }, { label: "Ann", pressed: "false" }, { label: "Bob", pressed: "false" },
  ]);

  const unnamed = await openEditor({ docs: PEOPLE_DOCS.slice(0, 1), viewer: { id: "me" }, chips: [{ kind: "mention", attrs: { id: "p1" } }] });
  expect(btnInfo(openChipMenu(unnamed, 'span[data-chip="mention"]')).map(({ label }) => label)).toStrictEqual(["Me (you)", "Ann"]);

  const known = await openEditor({ docs: PEOPLE_DOCS, viewer: { id: "p2", name: "Bob" }, chips: [{ kind: "mention", attrs: { id: "p2" } }] });
  expect(btnInfo(openChipMenu(known, 'span[data-chip="mention"]')).map(({ label, pressed }) => ({ label, pressed }))).toStrictEqual([
    { label: "Ann", pressed: "false" }, { label: "Bob (you)", pressed: "true" },
  ]);
});

test("[DOC-38] pick chip menu shows missing list notice, selects choices, and clears selection", async () => {
  const missing = await openEditor({ docs: ENUM_DOCS, chips: [{ kind: "pick", attrs: { enum: "gone", option: "x" } }] });
  const goneMenu = openChipMenu(missing, 'span[data-chip="pick"]');
  expect(Array.from(goneMenu.children, (child) => [child.tagName, child.textContent])).toStrictEqual([["P", "Its list of choices is gone."]]);

  const session = await openEditor({ docs: ENUM_DOCS, chips: [{ kind: "pick", attrs: { enum: "status", option: "done" } }] });
  const menu = openChipMenu(session, 'span[data-chip="pick"]');
  const topButtons = Array.from(menu.querySelectorAll<HTMLButtonElement>(":scope > button"));
  expect(topButtons.map((button) => ({
    label: button.getAttribute("aria-label"), sign: button.querySelector(".sign")?.textContent, pressed: button.getAttribute("aria-pressed"), tint: button.dataset.tint,
  }))).toStrictEqual([
    { label: "To do", sign: "●", pressed: "false", tint: "" },
    { label: "Done", sign: "●", pressed: "true", tint: "green" },
    { label: "Clear", sign: "○", pressed: null, tint: undefined },
  ]);
  menuBtn(menu, "To do").click();
  expect(el(session.element, 'span[data-chip="pick"]').dataset.option).toBe(COLLIDING);
  expect(menu.hidden).toBe(true);

  const reopened = openChipMenu(session, 'span[data-chip="pick"]');
  menuBtn(reopened, "Clear").click();
  expect(el(session.element, 'span[data-chip="pick"]').dataset.option).toBe("");
  expect(el(session.element, 'span[data-chip="pick"]').dataset.enum).toBe("status");
});

test("[DOC-39] pick chip edit choices renames options and updates or clears option colours", async () => {
  const session = await openEditor({ docs: ENUM_DOCS, chips: [{ kind: "pick", attrs: { enum: "status", option: "done" } }] });
  const menu = openChipMenu(session, 'span[data-chip="pick"]');
  const details = el(menu, "details");
  expect([details.firstElementChild?.tagName, details.firstElementChild?.textContent]).toStrictEqual(["SUMMARY", "Edit choices"]);
  const rows = Array.from(details.querySelectorAll<HTMLElement>(".option-row"));
  expect(rows.map((row) => [row.tagName, row.className])).toStrictEqual([["DIV", "option-row"], ["DIV", "option-row"], ["DIV", "option-row"]]);

  const todoName = inputEl(rowAt(rows, 0), 'input[aria-label="Name of To do"]');
  expect([todoName.value, todoName.getAttribute("maxlength")]).toStrictEqual(["To do", "100"]);
  todoName.value = "   ";
  todoName.dispatchEvent(new Event("change"));
  expect(session.commits).toHaveLength(0);

  todoName.value = "  Doing  ";
  todoName.dispatchEvent(new Event("change"));
  expect(session.commits.pop()).toStrictEqual([{ op: "put", collection: ENUMS, id: "status", data: { name: "Status", options: [{ id: COLLIDING, name: "Doing" }, { id: "done", name: "Done", color: "green" }] } }]);

  const todoColor = selectEl(rowAt(rows, 0), 'select[aria-label="Colour of To do"]');
  const doneColor = selectEl(rowAt(rows, 1), 'select[aria-label="Colour of Done"]');
  expect([todoColor.value, doneColor.value]).toStrictEqual(["none", "green"]);
  expect(Array.from(todoColor.options, (opt) => [opt.tagName, opt.value, opt.textContent])).toStrictEqual(["none", ...DOC_COLORS].map((tint) => ["OPTION", tint, tint]));

  todoColor.value = "blue";
  todoColor.dispatchEvent(new Event("change"));
  expect(session.commits.pop()).toStrictEqual([{ op: "put", collection: ENUMS, id: "status", data: { name: "Status", options: [{ id: COLLIDING, name: "To do", color: "blue" }, { id: "done", name: "Done", color: "green" }] } }]);

  doneColor.value = "none";
  doneColor.dispatchEvent(new Event("change"));
  expect(session.commits.pop()).toStrictEqual([{ op: "put", collection: ENUMS, id: "status", data: { name: "Status", options: [{ id: COLLIDING, name: "To do" }, { id: "done", name: "Done" }] } }]);
});

test("[DOC-39] pick chip add row adds non-empty choices via button and Enter with a fresh non-colliding id", async () => {
  const session = await openEditor({ docs: ENUM_DOCS, chips: [{ kind: "pick", attrs: { enum: "status", option: "done" } }] });
  const menu = openChipMenu(session, 'span[data-chip="pick"]');
  const input = inputEl(menu, 'input[aria-label="New choice"]');
  const addButton = menuBtn(menu, "Add choice");
  expect([input.getAttribute("placeholder"), input.getAttribute("maxlength")]).toStrictEqual(["New choice", "100"]);
  expect(svgPath(addButton).length).toBeGreaterThan(5);
  expect(svgPath(addButton)).not.toBe("undefined");

  input.value = "  Blocked  ";
  addButton.click();
  const expectedSeq = stepped();
  const firstId = freshId(new Set([COLLIDING, "done"]), expectedSeq);
  expect(firstId).not.toBe(COLLIDING);
  expect(session.commits.pop()).toStrictEqual([{ op: "put", collection: ENUMS, id: "status", data: { name: "Status", options: [{ id: COLLIDING, name: "To do" }, { id: "done", name: "Done", color: "green" }, { id: firstId, name: "Blocked" }] } }]);

  input.value = "   ";
  addButton.click();
  expect(session.commits).toHaveLength(0);
  freshId(new Set([COLLIDING, "done"]), expectedSeq);

  input.value = "Review";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "" }));
  expect(session.commits).toHaveLength(0);
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  const secondId = freshId(new Set([COLLIDING, "done"]), expectedSeq);
  expect(session.commits.pop()).toStrictEqual([{ op: "put", collection: ENUMS, id: "status", data: { name: "Status", options: [{ id: COLLIDING, name: "To do" }, { id: "done", name: "Done", color: "green" }, { id: secondId, name: "Review" }] } }]);
});

test("[DOC-24] [DOC-25] tab chip menu opens target tab, relinks to another tab, and handles deleted tabs", async () => {
  const first = await openEditor({ docs: TAB_DOCS, chips: [{ kind: "tab", attrs: { tab: "second" } }] });
  const menu = openChipMenu(first, 'span[data-chip="tab"]');
  const openBtn = menuBtn(menu, "Open Budget");
  const linkBtn = menuBtn(menu, "Link to Notes");
  expect(Array.from(menu.querySelectorAll("button"), (btn) => btn.getAttribute("aria-label"))).toStrictEqual(["Open Budget", "Link to Tab 1", "Link to Notes"]);
  expect([svgPath(openBtn) !== "undefined", svgPath(linkBtn) !== "undefined"]).toStrictEqual([true, true]);

  openBtn.click();
  await settle();
  expect([menu.hidden, first.followers.has("second")]).toStrictEqual([true, true]);

  const relink = await openEditor({ docs: TAB_DOCS, chips: [{ kind: "tab", attrs: { tab: "second" } }] });
  const relinkMenu = openChipMenu(relink, 'span[data-chip="tab"]');
  menuBtn(relinkMenu, "Link to Notes").click();
  expect([el(relink.element, 'span[data-chip="tab"]').dataset.tab, relinkMenu.hidden]).toStrictEqual(["first", true]);

  const deleted = await openEditor({ docs: TAB_DOCS, chips: [{ kind: "tab", attrs: { tab: "gone" } }] });
  const goneMenu = openChipMenu(deleted, 'span[data-chip="tab"]');
  expect([goneMenu.firstElementChild?.tagName, goneMenu.firstElementChild?.textContent]).toStrictEqual(["P", "This tab was deleted."]);
  expect(Array.from(goneMenu.querySelectorAll("button"), (btn) => btn.getAttribute("aria-label"))).toStrictEqual(["Link to Tab 1", "Link to Notes", "Link to Budget"]);
});

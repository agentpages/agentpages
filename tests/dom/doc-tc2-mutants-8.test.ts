import type { CallResult, Follower, LiveFollower, State } from "@agentpages/client";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { schema, stepsWritten, TEXT } from "@agentpages/prose";
import { type Commit, type Document, ENUMS, MAIN, TABS, type Timers, type ViewerAccess } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, onTestFinished, test, vi } from "vitest";
import * as Y from "yjs";

interface Mounted {
  host: HTMLElement;
  editor: DocEditor;
  liveIds: string[];
  shelves: Follower[];
}

const COMMIT: Commit = { changes: [], opId: "c8", by: { kind: "agent" }, at: "2026-10-08T12:00:00.000Z", seq: 8 };
const OK_RESULT: CallResult<Commit> = { ok: true, value: COMMIT };

const IDLE_TIMERS: Timers = { after: () => () => {} };

const encodeInline = (nodes: Node[]): Uint8Array => {
  const tr = new Transform(schema.node("doc", null, [schema.node("textblock", { id: "blk" })])).insert(1, nodes);
  const ydoc = new Y.Doc();
  ydoc.transact(() => { stepsWritten(ydoc.getText(TEXT), [[tr], { most: 1_000_000 }]); });
  return Y.encodeStateAsUpdate(ydoc);
};

const mountChips = async (nodes: Node[], options: { access?: ViewerAccess; docs?: Document[] } = {}): Promise<Mounted> => {
  const host = document.createElement("article");
  document.body.append(host);
  const liveIds: string[] = [];
  const shelves: Follower[] = [];
  const followers = new Map<string, LiveFollower>();
  const state: State = {
    watchUnsent: (notify) => { notify(0, true); return () => {}; },
    limits: { models: [], liveChanges: true, maxOpsPerCommit: 10, maxUpdateBytes: 20_000, maxLiveBytes: 1_000_000, maxDocumentBytes: 1024 },
    get: () => Promise.reject(new Error("unused")),
    list: () => Promise.reject(new Error("unused")),
    commit: () => Promise.resolve(OK_RESULT),
    follow: (_spec, to) => { shelves.push(to); to.reset(options.docs ?? [], 0); to.current(true); return () => {}; },
    live: ({ id }) => {
      liveIds.push(id);
      return {
        at: () => Promise.reject(new Error("unused")),
        history: () => Promise.reject(new Error("unused")),
        merge: () => Promise.resolve(OK_RESULT),
        follow: (to) => { followers.set(id, to); return () => {}; },
      };
    },
  };
  const editor = mountDocEditor(host, { scriptsOrigin: "https://scripts.example", state, timers: IDLE_TIMERS, random: () => 0.3, access: options.access ?? "write", openLink: () => {}, first: MAIN });
  let active = true;
  const close = (): void => {
    if (!active) return;
    active = false;
    editor.close();
  };
  onTestFinished(() => { close(); host.remove(); });
  await Promise.resolve();
  followers.get(MAIN)?.reset(encodeInline(nodes));
  followers.get(MAIN)?.current(true);
  await Promise.resolve();
  return { host, editor: { ...editor, close }, liveIds, shelves };
};

const requireValue = <T>(found: T | null, label: string): T => {
  if (found === null) throw new Error(`Missing ${label}`);
  return found;
};

const clickAt = (editor: DocEditor, { target, pos }: { target: EventTarget; pos: number }): boolean | void => {
  const event = new MouseEvent("click", { bubbles: true });
  Object.defineProperty(event, "target", { value: target });
  return editor.view.someProp("handleClick", (handle) => handle(editor.view, pos, event));
};

const pressOutside = (): void => {
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
};

test("[DOC-36] clicking a second chip at its start or trailing position opens that chip and reports handled", async () => {
  const { host, editor } = await mountChips([
    schema.node("date", { day: "2026-09-29" }),
    schema.text(" "),
    schema.node("date", { day: "2026-10-15" }),
  ]);
  const chips = host.querySelectorAll<HTMLElement>('span[data-chip="date"]');
  const second = requireValue(chips.item(1), "second date chip");
  const secondPos = editor.view.posAtDOM(second, 0);
  const menu = requireValue(host.querySelector<HTMLElement>(".chip-menu"), "chip menu");

  const assertSecondOpen = (pos: number): void => {
    expect(clickAt(editor, { target: second, pos })).toBe(true);
    expect([menu.hidden, requireValue(menu.querySelector<HTMLInputElement>("input"), "date input").value]).toStrictEqual([false, "2026-10-15"]);
  };

  assertSecondOpen(secondPos);
  pressOutside();
  expect(menu.hidden).toBe(true);
  assertSecondOpen(secondPos + 1);
});

test("[DOC-36] clicking non-chip targets at a chip position does not open the chip menu", async () => {
  const { host, editor } = await mountChips([schema.node("date", { day: "2026-09-29" }), schema.text(" note")]);
  const chip = requireValue(host.querySelector<HTMLElement>('span[data-chip="date"]'), "date chip");
  const pos = editor.view.posAtDOM(chip, 0);
  const paragraph = requireValue(host.querySelector<HTMLElement>(".ProseMirror p"), "paragraph");
  const textNode = requireValue(paragraph.lastChild, "text node");
  const menu = requireValue(host.querySelector<HTMLElement>(".chip-menu"), "chip menu");

  expect(clickAt(editor, { target: paragraph, pos })).toBeUndefined();
  expect(menu.hidden).toBe(true);

  expect(clickAt(editor, { target: textNode, pos })).toBeUndefined();
  expect(menu.hidden).toBe(true);
});

test("[DOC-36] Escape returns focus to the editor, outside pointerdown only dispatches when open, and close cleans up", async () => {
  const { host, editor } = await mountChips([schema.node("date", { day: "2026-09-29" })]);
  const chip = requireValue(host.querySelector<HTMLElement>('span[data-chip="date"]'), "date chip");
  const pos = editor.view.posAtDOM(chip, 0);
  const menu = requireValue(host.querySelector<HTMLElement>(".chip-menu"), "chip menu");
  const surface = requireValue(host.querySelector<HTMLElement>(".ProseMirror"), "ProseMirror");

  const closedState = editor.view.state;
  pressOutside();
  expect(editor.view.state).toBe(closedState);

  expect(clickAt(editor, { target: chip, pos })).toBe(true);
  const input = requireValue(menu.querySelector<HTMLInputElement>("input"), "date input");
  input.focus();
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(menu.hidden).toBe(true);
  expect(document.activeElement).toBe(surface);

  expect([menu.getAttribute("role"), menu.getAttribute("aria-label")]).toStrictEqual(["dialog", "Chip"]);

  expect([clickAt(editor, { target: chip, pos }), menu.hidden]).toStrictEqual([true, false]);
  menu.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  editor.view.dispatch(editor.view.state.tr.insertText("x", 1));
  expect(menu.hidden).toBe(false);
  pressOutside();
  expect(menu.hidden).toBe(true);

  expect(clickAt(editor, { target: chip, pos: pos + 1 })).toBe(true);
  const dispatchSpy = vi.spyOn(editor.view, "dispatch");
  const removeSpy = vi.spyOn(menu, "remove");
  editor.close();
  dispatchSpy.mockClear();
  expect(removeSpy).toHaveBeenCalledTimes(1);
  pressOutside();
  expect(dispatchSpy).not.toHaveBeenCalled();
});

test("[DOC-38] in a read-only editor, clicking a tab chip opens that tab while other chips do nothing", async () => {
  const tabs: Document[] = [
    { collection: TABS, id: "first", data: { name: "Notes", order: 1 }, revision: 1, updatedAt: "2026-10-01T12:00:00.000Z", updatedBy: { kind: "agent" } },
    { collection: TABS, id: "second", data: { name: "Budget", order: 2 }, revision: 1, updatedAt: "2026-10-01T12:00:00.000Z", updatedBy: { kind: "agent" } },
  ];
  const { host, editor, liveIds } = await mountChips(
    [schema.node("date", { day: "2026-09-29" }), schema.text(" "), schema.node("tab", { tab: "second" })],
    { access: "read", docs: tabs },
  );
  const menu = requireValue(host.querySelector<HTMLElement>(".chip-menu"), "chip menu");
  const dateChip = requireValue(host.querySelector<HTMLElement>('span[data-chip="date"]'), "date chip");
  const tabChip = requireValue(host.querySelector<HTMLElement>('span[data-chip="tab"]'), "tab chip");

  expect(liveIds).toStrictEqual([MAIN]);

  expect(clickAt(editor, { target: dateChip, pos: editor.view.posAtDOM(dateChip, 0) })).toBe(true);
  expect(menu.hidden).toBe(true);
  expect(liveIds).toStrictEqual([MAIN]);

  expect(clickAt(editor, { target: tabChip, pos: editor.view.posAtDOM(tabChip, 0) })).toBe(true);
  expect(menu.hidden).toBe(true);
  expect(liveIds).toStrictEqual([MAIN, "second"]);
});

const STATUS: Document = { collection: ENUMS, id: "status", data: { name: "Status", options: [{ id: "todo", name: "To do" }, { id: "done", name: "Done" }] }, revision: 1, updatedAt: COMMIT.at, updatedBy: { kind: "agent" } };

test("[DOC-39] a chip menu keeps the name a person edits until the chip or its list of choices changes", async () => {
  const { host, editor, shelves } = await mountChips([schema.node("pick", { enum: "status", option: "done" })], { docs: [STATUS] });
  const { view } = editor;
  clickAt(editor, { target: requireValue(host.querySelector('span[data-chip="pick"]'), "pick chip"), pos: 1 });
  const named = (name: string): HTMLInputElement | null => host.querySelector(`.chip-menu input[aria-label="Name of ${name}"]`);
  const commit = (changes: Commit["changes"]): void => { shelves.forEach((shelf) => { shelf.apply({ ...COMMIT, changes }, false); }); };
  const editing = requireValue(named("Done"), "name of Done");
  commit([]);
  view.dispatch(view.state.tr);
  expect(named("Done")).toBe(editing);

  view.dispatch(view.state.tr.setNodeAttribute(1, "option", "todo"));
  const redrawn = requireValue(named("Done"), "redrawn name of Done");
  commit([{ collection: ENUMS, id: "status", revision: 2, document: { ...STATUS, data: { name: "Status", options: [{ id: "done", name: "Shipped" }] }, revision: 2 } }]);
  expect([redrawn === editing, named("Done"), named("Shipped")?.value]).toStrictEqual([false, null, "Shipped"]);
});

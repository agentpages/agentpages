import type { CallResult, Follower, Identity, LiveFollower, LiveHandle, State } from "@agentpages/client";
import { docType, mountDocEditor } from "@agentpages/doc";
import { schema, stepsWritten, TEXT } from "@agentpages/prose";
import { type Document, ENUMS, MAIN, PEOPLE, type Revision, TABS, type Viewer, type ViewerAccess } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, onTestFinished, test } from "vitest";
import * as Y from "yjs";
import { manualTimers } from "../support/bridge.ts";
import { editing, paste } from "../support/doc-editor.ts";

interface ShelfFixture {
  documents: Document[];
  viewer?: Viewer;
  access?: ViewerAccess;
  first?: string;
  revisions?: Revision[];
  states?: Record<number, Uint8Array | null>;
}

const LIMITS = { maxDocumentBytes: 1024, maxLiveBytes: 1_000_000, maxUpdateBytes: 20_000, maxOpsPerCommit: 10, liveChanges: true, models: [] };

const stamp = (key: { collection: string; id: string }, body: { data: Record<string, unknown>; by: Document["updatedBy"] }): Document => ({
  collection: key.collection,
  id: key.id,
  data: body.data,
  revision: 1,
  updatedAt: "2026-09-29T12:00:00.000Z",
  updatedBy: body.by,
});

const personDoc = (id: string, name: string): Document => stamp({ collection: PEOPLE, id }, { data: { name }, by: { kind: "viewer", id } });

const tabDoc = (id: string, info: { name: string; order: number }): Document => stamp({ collection: TABS, id }, { data: info, by: { kind: "agent" } });

const enumDoc = (id: string, info: { name: string; options: { id: string; name: string; color?: string }[] }): Document =>
  stamp({ collection: ENUMS, id }, { data: info, by: { kind: "agent" } });

const refusing = (): never => {
  throw new Error("Unexpected state call");
};

const identityOf = (viewer: Viewer): Identity => ({
  get: () => Promise.resolve({ ok: true, value: viewer }),
});

const makeState = (fixture: ShelfFixture, followers: Map<string, LiveFollower>): State => {
  const liveFor = (id: string): LiveHandle => ({
    follow: (to) => {
      followers.set(id, to);
      return () => {};
    },
    merge: () => Promise.resolve({ ok: true, value: { seq: 1, at: "2026-09-29T12:00:00.000Z", by: { kind: "agent" }, opId: "op", changes: [] } }),
    history: () => Promise.resolve({ ok: true, value: { revisions: fixture.revisions ?? [] } }),
    at: (rev = 0): Promise<CallResult<Uint8Array | null>> => Promise.resolve({ ok: true, value: fixture.states?.[rev] ?? null }),
  });
  return {
    limits: LIMITS,
    get: refusing,
    list: refusing,
    commit: () => Promise.resolve({ ok: true, value: { seq: 1, at: "2026-09-29T12:00:00.000Z", by: { kind: "agent" }, opId: "op", changes: [] } }),
    follow: (_spec, to: Follower) => {
      to.reset(fixture.documents, 0);
      to.current(true);
      return () => {};
    },
    live: ({ id }) => liveFor(id),
    watchUnsent: (listen) => {
      listen(0, true);
      return () => {};
    },
  };
};

const flushMicrotasks = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

const mountFixture = async (fixture: ShelfFixture, bytes: Uint8Array): Promise<HTMLElement> => {
  const element = document.createElement("main");
  document.body.append(element);
  const followers = new Map<string, LiveFollower>();
  const state = makeState(fixture, followers);
  const first = fixture.first ?? MAIN;
  const editor = mountDocEditor(element, { scriptsOrigin: "https://scripts.example",
    state,
    timers: manualTimers(),
    random: () => 0.5,
    access: fixture.access ?? "read",
    openLink: () => {},
    first,
    ...(fixture.viewer === undefined ? {} : { identity: identityOf(fixture.viewer) }),
  });
  onTestFinished(() => {
    editor.close();
    element.remove();
  });
  await flushMicrotasks();
  followers.get(first)?.reset(bytes);
  followers.get(first)?.current(true);
  await flushMicrotasks();
  return element;
};

type ChipSpec = { kind: string; attrs: Record<string, unknown> };

const inlineOf = (item: string | ChipSpec): Node =>
  typeof item === "string" ? schema.text(item) : schema.node(item.kind, item.attrs);

const chipBytes = (items: (string | ChipSpec)[]): Uint8Array => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const block = schema.node("textblock", { id: "p1" }, items.map(inlineOf));
  const empty = schema.node("doc", null, [schema.node("textblock", { id: "p1" })]);
  const edit = new Transform(empty).replaceWith(0, empty.content.size, block);
  yjs.transact(() => {
    stepsWritten(text, [[edit], { most: Infinity }]);
  });
  return Y.encodeStateAsUpdate(yjs);
};

const unreadableBytes = (): Uint8Array => {
  const yjs = new Y.Doc();
  yjs.getText(TEXT).insert(0, "x1\n", { kind: "unknown-block-kind", depth: 0 });
  return Y.encodeStateAsUpdate(yjs);
};

const chipAttrs = (element: HTMLElement): Record<string, string | undefined>[] =>
  Array.from(element.querySelectorAll<HTMLElement>(".ProseMirror span[data-chip]"), (node) => ({
    tag: node.tagName,
    cls: node.className,
    chip: node.dataset.chip,
    label: node.dataset.label,
    tint: node.dataset.tint,
    broken: node.dataset.broken,
    day: node.dataset.day,
    id: node.dataset.id,
    enum: node.dataset.enum,
    option: node.dataset.option,
    tab: node.dataset.tab,
  }));

const inlineNodes = (doc: Node): { type: string; attrs: Record<string, unknown> }[] => {
  const found: { type: string; attrs: Record<string, unknown> }[] = [];
  doc.descendants((node) => {
    if (node.isInline && !node.isText) found.push({ type: node.type.name, attrs: { ...node.attrs } });
  });
  return found;
};

const rev = (revision: number, info: { at: string; by: Revision["by"] }): Revision => ({ revision, deleted: false, ...info });

const formatDay = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const formatTime = (at: string): string =>
  new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const clickRequired = (root: HTMLElement, selector: string): void => {
  const target = root.querySelector<HTMLElement>(selector);
  if (target === null) throw new Error(`Missing ${selector}`);
  target.click();
};

const SHELF_DOCS: Document[] = [
  personDoc("p1", "Ann"),
  personDoc("p2", "Bob"),
  enumDoc("priority", { name: "Priority", options: [{ id: "low", name: "Low" }] }),
  enumDoc("status", { name: "Status", options: [{ id: "todo", name: "To do" }, { id: "done", name: "Done", color: "green" }] }),
  tabDoc("second", { name: "Budget", order: 1 }),
];

const ALL_CHIPS = chipBytes([
  { kind: "date", attrs: { day: "2026-09-29" } },
  { kind: "mention", attrs: { id: "p2" } },
  { kind: "mention", attrs: { id: "me" } },
  { kind: "mention", attrs: { id: "ghost" } },
  { kind: "pick", attrs: { enum: "status", option: "done" } },
  { kind: "pick", attrs: { enum: "status", option: "todo" } },
  { kind: "pick", attrs: { enum: "status", option: "" } },
  { kind: "pick", attrs: { enum: "status", option: "removed" } },
  { kind: "pick", attrs: { enum: "missing", option: "x" } },
  { kind: "tab", attrs: { tab: "second" } },
  { kind: "tab", attrs: { tab: "gone" } },
]);

test("[DOC-36] [DOC-37] [DOC-38] [DOC-39] [DOC-24] [DOC-25] every chip renders its DOM attributes, label, tint and broken state", async () => {
  const element = await mountFixture({ documents: SHELF_DOCS, viewer: { id: "me", name: "Kunal" } }, ALL_CHIPS);

  expect(chipAttrs(element)).toStrictEqual([
    { tag: "SPAN", cls: "chip", chip: "date", label: formatDay("2026-09-29"), tint: undefined, broken: undefined, day: "2026-09-29", id: undefined, enum: undefined, option: undefined, tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "mention", label: "@Bob", tint: undefined, broken: undefined, day: undefined, id: "p2", enum: undefined, option: undefined, tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "mention", label: "@Kunal", tint: undefined, broken: undefined, day: undefined, id: "me", enum: undefined, option: undefined, tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "mention", label: "@someone", tint: undefined, broken: "true", day: undefined, id: "ghost", enum: undefined, option: undefined, tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "pick", label: "Done", tint: "green", broken: undefined, day: undefined, id: undefined, enum: "status", option: "done", tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "pick", label: "To do", tint: undefined, broken: undefined, day: undefined, id: undefined, enum: "status", option: "todo", tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "pick", label: "Choose…", tint: undefined, broken: undefined, day: undefined, id: undefined, enum: "status", option: "", tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "pick", label: "Removed choice", tint: undefined, broken: "true", day: undefined, id: undefined, enum: "status", option: "removed", tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "pick", label: "Removed choice", tint: undefined, broken: "true", day: undefined, id: undefined, enum: "missing", option: "x", tab: undefined },
    { tag: "SPAN", cls: "chip", chip: "tab", label: "Budget", tint: undefined, broken: undefined, day: undefined, id: undefined, enum: undefined, option: undefined, tab: "second" },
    { tag: "SPAN", cls: "chip", chip: "tab", label: "Deleted tab", tint: undefined, broken: "true", day: undefined, id: undefined, enum: undefined, option: undefined, tab: "gone" },
  ]);
});

test("[DOC-37] a mention chip shows @someone when no viewer is signed in", async () => {
  const element = await mountFixture({ documents: [] }, chipBytes([{ kind: "mention", attrs: { id: "ghost" } }]));

  expect(chipAttrs(element)).toStrictEqual([
    { tag: "SPAN", cls: "chip", chip: "mention", label: "@someone", tint: undefined, broken: "true", day: undefined, id: "ghost", enum: undefined, option: undefined, tab: undefined },
  ]);
});

test("[DOC-36] docType includes the chips guide", () => {
  expect(docType("", { scriptsOrigin: "https://scripts.example" }).guides.chips).toContain(":date[2026-09-29]");
});

test("[DOC-36] [DOC-37] [DOC-38] [DOC-24] pasting chip HTML keeps valid chips and rejects invalid dates", () => {
  const editor = editing(["|"]);
  const html = [
    `<span data-chip="date" data-day="2026-09-29"></span>`,
    `<span data-chip="date" data-day="not-a-day"></span>`,
    `<span data-chip="mention" data-id="p2"></span>`,
    `<span data-chip="pick" data-enum="status" data-option="done"></span>`,
    `<span data-chip="tab" data-tab="second"></span>`,
  ].join("");
  paste(editor, { html: `<p>${html}</p>` });

  expect(inlineNodes(editor.view.state.doc)).toStrictEqual([
    { type: "date", attrs: { day: "2026-09-29" } },
    { type: "mention", attrs: { id: "p2" } },
    { type: "pick", attrs: { enum: "status", option: "done" } },
    { type: "tab", attrs: { tab: "second" } },
  ]);
});

const HISTORY_REVISIONS: Revision[] = [
  rev(9, { at: "2026-09-29T12:15:00.000Z", by: { kind: "agent" } }),
  rev(8, { at: "2026-09-29T12:08:00.000Z", by: { kind: "agent" } }),
  rev(7, { at: "2026-09-29T12:00:00.000Z", by: { kind: "agent" } }),
  rev(6, { at: "2026-09-29T11:59:00.000Z", by: { kind: "anonymous" } }),
  rev(5, { at: "2026-09-29T11:58:00.000Z", by: { kind: "viewer", id: "me" } }),
  rev(4, { at: "2026-09-29T11:48:00.000Z", by: { kind: "viewer", id: "me" } }),
  rev(3, { at: "2026-09-29T11:37:59.999Z", by: { kind: "viewer", id: "me" } }),
  rev(2, { at: "2026-09-29T11:37:00.000Z", by: { kind: "viewer", id: "p2" } }),
  rev(1, { at: "2026-09-29T11:36:00.000Z", by: { kind: "viewer", id: "ghost" } }),
];

test("[DOC-85] version history groups revisions by author and ten-minute window and previews chips or unreadable states", async () => {
  const states: Record<number, Uint8Array | null> = {
    9: chipBytes(["Hello ", { kind: "mention", attrs: { id: "p2" } }]),
    1: unreadableBytes(),
  };
  const element = await mountFixture({ documents: SHELF_DOCS, viewer: { id: "me", name: "Kunal" }, revisions: HISTORY_REVISIONS, states }, chipBytes(["now"]));
  clickRequired(element, 'button[aria-label="Version history"]');
  await flushMicrotasks();

  const rows = Array.from(element.querySelectorAll(".history .versions li button"), (button) => ({
    title: button.querySelector("strong")?.textContent,
    meta: button.querySelector("span")?.textContent,
  }));
  expect(rows).toStrictEqual([
    { title: "Now", meta: `${formatTime("2026-09-29T12:00:00.000Z")} – ${formatTime("2026-09-29T12:15:00.000Z")} · 3 changes by Agent` },
    { title: "Someone", meta: `${formatTime("2026-09-29T11:59:00.000Z")} · 1 change` },
    { title: "You", meta: `${formatTime("2026-09-29T11:48:00.000Z")} – ${formatTime("2026-09-29T11:58:00.000Z")} · 2 changes` },
    { title: "You", meta: `${formatTime("2026-09-29T11:37:59.999Z")} · 1 change` },
    { title: "Bob", meta: `${formatTime("2026-09-29T11:37:00.000Z")} · 1 change` },
    { title: "Someone", meta: `${formatTime("2026-09-29T11:36:00.000Z")} · 1 change` },
  ]);

  clickRequired(element, ".history .versions li:first-child button");
  await flushMicrotasks();
  const previewChip = element.querySelector<HTMLElement>(".history .preview .then span[data-chip]");
  expect(element.querySelector(".history .preview .then")?.textContent).toContain("Hello");
  expect(previewChip?.tagName).toBe("SPAN");
  expect(previewChip?.dataset.label).toBe("@Bob");

  clickRequired(element, ".history .versions li:last-child button");
  await flushMicrotasks();
  expect(element.querySelector(".history .preview")?.textContent).toBe("This version cannot be read now.");
});

test("[DOC-85] version history names known people when no viewer is signed in", async () => {
  const element = await mountFixture({ documents: [personDoc("p1", "Ann"), personDoc("p2", "Bob")], revisions: [rev(1, { at: "2026-09-29T12:00:00.000Z", by: { kind: "viewer", id: "p2" } })] }, chipBytes(["hi"]));
  clickRequired(element, 'button[aria-label="Version history"]');
  await flushMicrotasks();

  expect(element.querySelector(".history .versions li button span")?.textContent).toContain("by Bob");
});

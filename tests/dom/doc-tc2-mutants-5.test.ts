import { expect, onTestFinished, test, vi } from "vitest";
import type { CallResult, Follower, LiveFollower, LiveHandle } from "@agentpages/client";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { schema, stepsWritten, TEXT } from "@agentpages/prose";
import { type Commit, type Document, MAIN, MAIN_NAME, type Revision, TABS, type ViewerAccess } from "@agentpages/protocol";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { manualTimers } from "../support/bridge.ts";
import { MAX_UPDATE_BYTES, mounted, reset } from "../support/doc-editor.ts";
import { fakeLive } from "../support/fake-live.ts";

interface PendingMerge {
  id: string;
  finish: () => void;
}

interface RigOptions {
  access?: ViewerAccess;
  first?: string;
  docs?: Document[];
  states?: Record<number, Uint8Array | null>;
  revisions?: Revision[];
}

interface LiveBag {
  options: RigOptions;
  live: Map<string, LiveFollower>;
  followCount: Map<string, number>;
  unfollowed: string[];
  merges: PendingMerge[];
}

interface Rig {
  element: HTMLElement;
  editor: DocEditor;
  bag: LiveBag;
  shelf: () => Follower;
}

const COMMIT_OK: CallResult<Commit> = {
  ok: true,
  value: { seq: 1, at: "2026-10-01T12:00:00.000Z", by: { kind: "agent" }, opId: "c1", changes: [] },
};

const blockBytes = (nodes: ReturnType<typeof schema.text>[]): Uint8Array => {
  const ydoc = new Y.Doc();
  const base = schema.node("doc", null, [schema.node("textblock", { id: "b1" })]);
  const next = schema.node("textblock", { id: "b1" }, nodes);
  const tr = new Transform(base).replaceWith(0, base.content.size, next);
  ydoc.transact(() => {
    stepsWritten(ydoc.getText(TEXT), [[tr], { most: Infinity }]);
  });
  return Y.encodeStateAsUpdate(ydoc);
};

const tabEntry = (id: string, data: { name: string; order: number }): Document => ({
  collection: TABS,
  id,
  data,
  revision: 1,
  updatedAt: "2026-10-01T12:00:00.000Z",
  updatedBy: { kind: "agent" },
});

const ticks = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const createLive = (id: string, bag: LiveBag): LiveHandle => ({
  follow: (listener) => {
    bag.live.set(id, listener);
    bag.followCount.set(id, (bag.followCount.get(id) ?? 0) + 1);
    return () => {
      bag.unfollowed.push(id);
    };
  },
  merge: () =>
    new Promise<CallResult<Commit>>((resolve) => {
      bag.merges.push({ id, finish: () => { resolve(COMMIT_OK); } });
    }),
  history: () => Promise.resolve({ ok: true, value: { revisions: bag.options.revisions ?? [] } }),
  at: (rev = 0) => Promise.resolve({ ok: true, value: bag.options.states?.[rev] ?? null }),
});

const mountRig = (options: RigOptions = {}): Rig => {
  const element = document.createElement("main");
  document.body.append(element);
  const bag: LiveBag = { options, live: new Map(), followCount: new Map(), unfollowed: [], merges: [] };
  let shelfListener: Follower | undefined;
  const state = {
    ...fakeLive(MAX_UPDATE_BYTES).state,
    commit: () => Promise.resolve(COMMIT_OK),
    follow: (_spec: unknown, listener: Follower) => {
      shelfListener = listener;
      listener.reset(options.docs ?? [], 0);
      listener.current(true);
      return () => {};
    },
    live: ({ id }: { id: string }) => createLive(id, bag),
  };
  const editor = mountDocEditor(element, { scriptsOrigin: "https://scripts.example",
    state,
    timers: manualTimers(),
    random: () => 0.25,
    access: options.access ?? "write",
    openLink: () => {},
    first: options.first ?? MAIN,
  });
  onTestFinished(() => {
    editor.close();
    element.remove();
  });
  const shelf = (): Follower => {
    if (shelfListener === undefined) throw new Error("Shelf did not follow");
    return shelfListener;
  };
  return { element, editor, bag, shelf };
};

const loadTab = ({ bag }: Rig, { id, bytes }: { id: string; bytes: Uint8Array }): void => {
  const follower = bag.live.get(id);
  if (follower === undefined) throw new Error(`Missing follower ${id}`);
  follower.reset(bytes);
  follower.current(true);
};

const mustQuery = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new TypeError(`Not HTMLElement: ${selector}`);
  return found;
};

const tabButton = (root: HTMLElement, name: string): HTMLButtonElement => {
  const found = Array.from(root.querySelectorAll<HTMLButtonElement>("button.tab")).find((btn) => btn.textContent === name);
  if (found === undefined) throw new Error(`Missing tab ${name}`);
  return found;
};

test("[DOC-22] toast mounts with polite aria-live and empty hidden attribute, and removes itself on close", () => {
  const { element, close } = mounted("write");
  const toast = mustQuery(element, ".toast");
  const removeSpy = vi.spyOn(toast, "remove");

  expect(toast.getAttribute("aria-live")).toBe("polite");
  expect(toast.getAttribute("hidden")).toBe("");
  close();
  expect(removeSpy).toHaveBeenCalledTimes(1);
});

test("[DOC-10] [DOC-11] page style dialog has no extra nodes without files port and hides button for readers", () => {
  const editor = mounted("read");
  reset(editor);

  const dialog = mustQuery(editor.element, ".floating.look");
  const button = mustQuery(editor.element, ".look-button");

  expect(dialog.childNodes).toHaveLength(3);
  expect(button.hidden).toBe(true);
});

test("[DOC-85] anonymous viewer sees anonymous revisions labeled Someone and previews non-empty and null states", async () => {
  const revisions: Revision[] = [
    { revision: 2, at: "2026-10-01T12:00:00.000Z", by: { kind: "anonymous" }, deleted: false },
    { revision: 1, at: "2026-10-01T10:00:00.000Z", by: { kind: "anonymous" }, deleted: false },
  ];
  const draft = blockBytes([schema.text("Saved draft")]);
  const rig = mountRig({ access: "read", revisions, states: { 2: draft, 1: null } });
  loadTab(rig, { id: MAIN, bytes: draft });

  mustQuery(rig.element, ".history-button").click();
  await ticks();

  const [newest, oldest] = Array.from(rig.element.querySelectorAll<HTMLButtonElement>(".version"));
  expect([newest?.textContent, oldest?.textContent]).toStrictEqual([expect.stringContaining("by Someone"), expect.stringContaining("Someone")]);
  expect(newest?.textContent).not.toContain("You");

  newest?.click();
  await ticks();
  expect(mustQuery(rig.element, ".preview .then").textContent).toBe("Saved draft");

  oldest?.click();
  await ticks();
  expect(mustQuery(rig.element, ".preview .then").textContent).toBe("");
});

test("[DOC-22] switching tabs ignores active tab, blanks editor, flushes immediately, stops old updates, and closes when saved", async () => {
  const rig = mountRig({ docs: [tabEntry("t2", { name: "Notes", order: 1 })] });
  const alpha = blockBytes([schema.text("Alpha")]);
  loadTab(rig, { id: MAIN, bytes: alpha });

  tabButton(rig.element, MAIN_NAME).click();
  expect(rig.bag.followCount.get(MAIN)).toBe(1);
  expect(rig.editor.view.state.doc.textContent).toBe("Alpha");

  tabButton(rig.element, "Notes").click();
  expect(rig.editor.view.state.doc.textContent).toBe("");
  expect(rig.bag.unfollowed).toStrictEqual([MAIN]);

  loadTab(rig, { id: "t2", bytes: blockBytes([schema.text("Beta")]) });
  rig.editor.view.dispatch(rig.editor.view.state.tr.insertText("!", 1));

  tabButton(rig.element, MAIN_NAME).click();
  expect(rig.bag.merges.map(({ id }) => id)).toStrictEqual(["t2"]);
  expect(rig.bag.unfollowed).toStrictEqual([MAIN]);

  loadTab(rig, { id: MAIN, bytes: alpha });
  rig.bag.live.get("t2")?.reset(blockBytes([schema.text("Leaked")]));
  expect(rig.editor.view.state.doc.textContent).toBe("Alpha");

  rig.bag.merges[0]?.finish();
  await ticks();
  expect(rig.bag.unfollowed).toStrictEqual([MAIN, "t2"]);
});

test("[DOC-22] [DOC-24] shelf updates refresh tab chips and fall back to main when the open tab is deleted remotely", () => {
  const rig = mountRig({ docs: [tabEntry("t2", { name: "Beta", order: 1 })], first: "t2" });
  loadTab(rig, { id: "t2", bytes: blockBytes([schema.node("tab", { tab: "t2" })]) });

  expect(mustQuery(rig.element, 'span[data-chip="tab"]').dataset.label).toBe("Beta");

  rig.shelf().apply({
    seq: 2,
    at: "2026-10-01T12:01:00.000Z",
    by: { kind: "agent" },
    opId: "r1",
    changes: [{ collection: TABS, id: "t2", revision: 2, document: tabEntry("t2", { name: "Gamma", order: 1 }) }],
  }, false);
  expect(mustQuery(rig.element, 'span[data-chip="tab"]').dataset.label).toBe("Gamma");

  rig.shelf().apply({
    seq: 3,
    at: "2026-10-01T12:02:00.000Z",
    by: { kind: "agent" },
    opId: "d1",
    changes: [{ collection: TABS, id: "t2", revision: 3, document: null }],
  }, false);
  expect(mustQuery(rig.element, '[aria-current="page"]').textContent).toBe(MAIN_NAME);
  expect(rig.bag.followCount.get(MAIN)).toBe(1);
});

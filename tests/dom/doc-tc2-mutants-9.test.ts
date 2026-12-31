import { expect, onTestFinished, test } from "vitest";
import type { CallResult, Follower, Identity, LiveHandle, State } from "@agentpages/client";
import { mountDocEditor } from "@agentpages/doc";
import { BODY, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { type Actor, type Commit, type Document, MAIN, PEOPLE, type Viewer, type ViewerAccess } from "@agentpages/protocol";
import { Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { manualTimers } from "../support/bridge.ts";

interface ShelfCaseOpts {
  docs?: Document[];
  deferReset?: boolean;
  mentionIds?: string[];
  viewer?: Viewer | null;
  deferIdentity?: boolean;
  access?: ViewerAccess;
  first?: string;
}

interface ShelfStateBag {
  state: State;
  commits: Parameters<State["commit"]>[0][];
  liveTargets: { collection: string; id: string }[];
  unfollowed: () => number;
  resetDocs: (docs: Document[]) => void;
}

interface ShelfHarness extends Omit<ShelfStateBag, "state"> {
  element: HTMLElement;
  close: () => void;
  resolveViewer: (viewer: Viewer | null) => void;
}

const COMMIT_OK: CallResult<Commit> = {
  ok: true,
  value: { changes: [], opId: "s9", by: { kind: "agent" }, at: "2026-10-09T12:00:00.000Z", seq: 9 },
};

const tick = (): Promise<void> => new Promise((done) => {
  setTimeout(done, 0);
});

const personDoc = (spec: { collection: string; id: string; name: string; updatedBy: Actor }): Document => ({
  collection: spec.collection,
  id: spec.id,
  revision: 1,
  updatedAt: "2026-10-01T12:00:00.000Z",
  updatedBy: spec.updatedBy,
  data: { name: spec.name },
});

const mentionBytes = (ids: readonly string[]): Uint8Array => {
  const live = new Y.Doc();
  const content = ids.map((id) => schema.node("mention", { id }));
  const step = new Transform(schema.node("doc", null, [schema.node("textblock", { id: "m1" })])).insert(1, content);
  live.transact(() => { stepsWritten(live.getText(TEXT), [[step], { most: 999_999 }]); });
  return Y.encodeStateAsUpdate(live);
};

const buildIdentity = (opts: ShelfCaseOpts): { identity?: Identity; resolveViewer: (viewer: Viewer | null) => void } => {
  if (opts.deferIdentity === true) {
    let finish: ((res: CallResult<Viewer | null>) => void) | undefined;
    const pending = new Promise<CallResult<Viewer | null>>((resolve) => { finish = resolve; });
    return {
      identity: { get: () => pending },
      resolveViewer: (viewer) => { finish?.({ ok: true, value: viewer }); },
    };
  }
  const viewer = opts.viewer;
  return {
    ...(viewer === undefined ? {} : { identity: { get: () => Promise.resolve({ ok: true, value: viewer }) } }),
    resolveViewer: () => {},
  };
};

const buildLive = (bytes: Uint8Array, liveTargets: { collection: string; id: string }[]): State["live"] =>
  (target): LiveHandle => {
    liveTargets.push(target);
    return {
      follow: (to) => { to.reset(bytes); to.current(true); return () => {}; },
      merge: () => Promise.resolve(COMMIT_OK),
      history: () => Promise.resolve({ ok: true, value: { revisions: [] } }),
      at: () => Promise.resolve({ ok: true, value: null }),
    };
  };

const unused = (): Promise<never> => Promise.reject(new Error("unused"));

const buildState = (opts: ShelfCaseOpts): ShelfStateBag => {
  const commits: Parameters<State["commit"]>[0][] = [];
  const liveTargets: { collection: string; id: string }[] = [];
  let follower: Follower | null = null;
  let stops = 0;
  const state: State = {
    live: buildLive(mentionBytes(opts.mentionIds ?? []), liveTargets),
    follow: (_spec, to) => {
      follower = to;
      if (opts.deferReset !== true) { to.reset(opts.docs ?? [], 0); to.current(true); }
      return () => { stops += 1; };
    },
    commit: (input) => { commits.push(input); return Promise.resolve(COMMIT_OK); },
    list: unused,
    get: unused,
    limits: { maxDocumentBytes: 1024, maxLiveBytes: 1_000_000, maxUpdateBytes: 65_536, maxOpsPerCommit: 10, liveChanges: true, models: [] },
    watchUnsent: (notify) => { notify(0, true); return () => {}; },
  };
  return { state, commits, liveTargets, unfollowed: () => stops, resetDocs: (docs) => { follower?.reset(docs, 0); } };
};

const mountShelfCase = (opts: ShelfCaseOpts): ShelfHarness => {
  const element = document.createElement("div");
  document.body.append(element);
  const { state, commits, liveTargets, unfollowed, resetDocs } = buildState(opts);
  const { identity, resolveViewer } = buildIdentity(opts);
  const editor = mountDocEditor(element, { scriptsOrigin: "https://scripts.example",
    state,
    timers: manualTimers(),
    random: () => 0.5,
    access: opts.access ?? "write",
    openLink: () => {},
    first: opts.first ?? MAIN,
    ...(identity ? { identity } : {}),
  });
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    editor.close();
  };
  onTestFinished(() => { close(); element.remove(); });
  return { element, close, commits, liveTargets, unfollowed, resetDocs, resolveViewer };
};

const mentionLabels = (root: ParentNode): { id: string | undefined; label: string | undefined; broken: string | undefined }[] =>
  Array.from(root.querySelectorAll<HTMLElement>('span[data-chip="mention"]')).map((node) => ({
    id: node.dataset.id,
    label: node.dataset.label,
    broken: node.dataset.broken,
  }));

test("[DOC-37] [DOC-38] shelf filters people by collection and own viewer authorship", () => {
  const rawAgent = { kind: "agent" as const, id: "p3" };
  const agentWithId: Actor = rawAgent;
  const { element } = mountShelfCase({
    docs: [
      personDoc({ collection: PEOPLE, id: "p1", name: "Alice", updatedBy: { kind: "viewer", id: "p1" } }),
      personDoc({ collection: PEOPLE, id: "p2", name: "Spoofed", updatedBy: { kind: "viewer", id: "p1" } }),
      personDoc({ collection: PEOPLE, id: "p3", name: "AgentSpoof", updatedBy: agentWithId }),
      personDoc({ collection: "other", id: "p4", name: "WrongCol", updatedBy: { kind: "viewer", id: "p4" } }),
    ],
    mentionIds: ["p1", "p2", "p3", "p4"],
  });

  expect(mentionLabels(element)).toStrictEqual([
    { id: "p1", label: "@Alice", broken: undefined },
    { id: "p2", label: "@someone", broken: "true" },
    { id: "p3", label: "@someone", broken: "true" },
    { id: "p4", label: "@someone", broken: "true" },
  ]);
});

test("[DOC-37] shelf introduces viewer with page scope, slices long names, and skips empty or matching entries", async () => {
  const fresh = mountShelfCase({ docs: [], viewer: { id: "v1", name: "Ada" } });
  const blank = mountShelfCase({ docs: [], viewer: { id: "v1", name: "" } });
  const known = mountShelfCase({
    docs: [
      personDoc({ collection: PEOPLE, id: "v2", name: "Grace", updatedBy: { kind: "viewer", id: "v2" } }),
      personDoc({ collection: PEOPLE, id: "v1", name: "Ada", updatedBy: { kind: "viewer", id: "v1" } }),
    ],
    viewer: { id: "v1", name: "Ada" },
  });
  const sameName = mountShelfCase({
    docs: [personDoc({ collection: PEOPLE, id: "v2", name: "Ada", updatedBy: { kind: "viewer", id: "v2" } })],
    viewer: { id: "v1", name: "Ada" },
  });
  const renamed = mountShelfCase({
    docs: [personDoc({ collection: PEOPLE, id: "v1", name: "Ada Old", updatedBy: { kind: "viewer", id: "v1" } })],
    viewer: { id: "v1", name: "Ada New" },
  });
  const longName = mountShelfCase({ docs: [], viewer: { id: "v1", name: "z".repeat(120) } });
  const readOnly = mountShelfCase({ access: "read", docs: [], viewer: { id: "v1", name: "Ada" } });

  await tick();

  expect(fresh.commits).toStrictEqual([{ scope: "page", ops: [{ op: "put", collection: PEOPLE, id: "v1", data: { name: "Ada" } }] }]);
  expect([blank.commits, known.commits, readOnly.commits]).toStrictEqual([[], [], []]);
  expect(sameName.commits).toStrictEqual([{ scope: "page", ops: [{ op: "put", collection: PEOPLE, id: "v1", data: { name: "Ada" } }] }]);
  expect(renamed.commits).toStrictEqual([{ scope: "page", ops: [{ op: "put", collection: PEOPLE, id: "v1", data: { name: "Ada New" } }] }]);
  expect(longName.commits).toStrictEqual([{ scope: "page", ops: [{ op: "put", collection: PEOPLE, id: "v1", data: { name: "z".repeat(100) } }] }]);
});

test("[DOC-37] shelf waits for initial reset before introducing viewer and notifies watchers when identity resolves", async () => {
  const beforeReset = mountShelfCase({ deferReset: true, viewer: { id: "v1", name: "Ada" }, mentionIds: ["p1"] });
  await tick();
  expect(beforeReset.commits).toStrictEqual([]);
  beforeReset.resetDocs([personDoc({ collection: PEOPLE, id: "p1", name: "Bob", updatedBy: { kind: "viewer", id: "p1" } })]);
  expect(beforeReset.commits).toStrictEqual([{ scope: "page", ops: [{ op: "put", collection: PEOPLE, id: "v1", data: { name: "Ada" } }] }]);
  expect(mentionLabels(beforeReset.element)).toStrictEqual([{ id: "p1", label: "@Bob", broken: undefined }]);
  beforeReset.resetDocs([]);
  expect(beforeReset.commits).toHaveLength(1);
  expect(mentionLabels(beforeReset.element)).toStrictEqual([{ id: "p1", label: "@someone", broken: "true" }]);

  const afterReset = mountShelfCase({ docs: [], deferIdentity: true, mentionIds: ["v1"] });
  expect(mentionLabels(afterReset.element)).toStrictEqual([{ id: "v1", label: "@someone", broken: "true" }]);

  afterReset.resolveViewer({ id: "v1", name: "Ada" });
  await tick();

  expect(mentionLabels(afterReset.element)).toStrictEqual([{ id: "v1", label: "@Ada", broken: undefined }]);
  expect(afterReset.commits).toStrictEqual([{ scope: "page", ops: [{ op: "put", collection: PEOPLE, id: "v1", data: { name: "Ada" } }] }]);
});

test("[DOC-22] [DOC-23] shelf close clears listeners so late identity resolution does not trigger tab fallback", async () => {
  const harness = mountShelfCase({ docs: [], deferIdentity: true, first: "t2" });
  expect(harness.liveTargets).toStrictEqual([{ collection: BODY, id: "t2" }]);

  harness.close();
  expect(harness.unfollowed()).toBe(1);
  harness.resolveViewer({ id: "v1", name: "Ada" });
  await tick();

  expect(harness.liveTargets).toStrictEqual([{ collection: BODY, id: "t2" }]);
});

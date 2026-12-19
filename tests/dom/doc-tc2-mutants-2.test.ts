import type { CallResult, Files, Follower, LiveFollower, State } from "@agentpages/client";
import { type DocEditor, mountDocEditor, mountDocView } from "@agentpages/doc";
import { againOf, TEXT, yjsOf } from "@agentpages/prose";
import { type Commit, type DocImportResult, type Document, type FileInfo, MAIN, type Op, TABS, UI_INITIALIZE } from "@agentpages/protocol";
import { expect, onTestFinished, test, vi } from "vitest";
import * as Y from "yjs";
import { type ManualTimers, manualTimers } from "../support/bridge.ts";
import { bench, CAPABILITY, initialized, LIST } from "../support/client.ts";
import { editing, mounted, others } from "../support/doc-editor.ts";
import { inTurn } from "../support/turns.ts";

interface Harness { element: HTMLElement; editor: DocEditor; timers: ManualTimers; activeTimers: () => number; followers: Map<string, LiveFollower>; commits: Op[][] }
interface FakeFileCalls { download: unknown[]; put: { id?: string; name?: string; mimeType?: string; bytes?: Uint8Array }[]; imported: { fileId?: string; id?: string }[]; deleted: string[] }

const OK_COMMIT: CallResult<Commit> = { ok: true, value: { seq: 1, at: "2026-09-29T12:00:00.000Z", by: { kind: "agent" }, opId: "op", changes: [] } };
const LIMITS = { maxDocumentBytes: 1024, maxLiveBytes: 1_000_000, maxUpdateBytes: 20_000, maxOpsPerCommit: 10, liveChanges: true, models: [] };
const unused = (): never => { throw new Error("Unexpected call"); };
const settle = async (): Promise<void> => { await new Promise((resolve) => { setTimeout(resolve, 0); }); };

const trackedTimers = (): { timers: ManualTimers; active: () => number } => {
  const inner = manualTimers();
  let pending = 0;
  return {
    active: () => pending,
    timers: {
      ...inner,
      now: () => inner.now(),
      advance: (ms) => { inner.advance(ms); },
      after: (ms, fn) => {
        let live = true;
        pending += 1;
        const drop = (): void => { if (live) pending -= 1; live = false; };
        const stop = inner.after(ms, () => { drop(); fn(); });
        return () => { drop(); stop(); };
      },
    },
  };
};

const toTabDocs = (tabs: { id: string; name: string; order: number }[]): Document[] =>
  tabs.map(({ id, name, order }) => ({ collection: TABS, id, data: { name, order }, revision: 1, updatedAt: "2026-09-29T12:00:00.000Z", updatedBy: { kind: "agent" } }));

const makeHarnessState = (tabs: Document[], store: { followers: Map<string, LiveFollower>; commits: Op[][] }): State => {
  let shelfFollower: Follower | undefined;
  const docs = new Map(tabs.map((doc) => [doc.id, doc]));
  return {
    limits: LIMITS, get: unused, list: unused,
    commit: ({ ops }) => {
      store.commits.push([...ops]);
      for (const op of ops) if (op.op === "delete") docs.delete(op.id);
      shelfFollower?.reset([...docs.values()], 0);
      return Promise.resolve(OK_COMMIT);
    },
    follow: (_spec, to) => { shelfFollower = to; to.reset([...docs.values()], 0); to.current(true); return () => {}; },
    live: ({ id }) => ({ merge: () => new Promise(() => {}), follow: (to) => { store.followers.set(id, to); return () => {}; }, history: unused, at: unused }),
    watchUnsent: (notify) => { notify(0, true); return () => {}; },
  };
};

const mountHarness = (options: { tabs?: { id: string; name: string; order: number }[]; first?: string; files?: Files } = {}): Harness => {
  const element = document.createElement("main");
  document.body.append(element);
  const { timers, active } = trackedTimers();
  const followers = new Map<string, LiveFollower>();
  const commits: Op[][] = [];
  const state = makeHarnessState(toTabDocs(options.tabs ?? []), { followers, commits });
  let seed = 1;
  const random = (): number => { seed = (seed * 16_807) % 2_147_483_647; return seed / 2_147_483_647; };
  const editor = mountDocEditor(element, { scriptsOrigin: "https://scripts.example", state, timers, random, access: "write", openLink: () => {}, first: options.first ?? MAIN, ...(options.files === undefined ? {} : { files: options.files }) });
  onTestFinished(() => { editor.close(); element.remove(); });
  return { element, editor, timers, activeTimers: active, followers, commits };
};

const buttonByLabel = (root: HTMLElement, label: string): HTMLButtonElement => {
  const found = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (found === null) throw new Error(`Missing ${label}`);
  return found;
};
const toastOf = (root: HTMLElement): HTMLElement => {
  const found = root.querySelector<HTMLElement>(".toast");
  if (found === null) throw new Error("Missing toast");
  return found;
};
const undoOf = (toast: HTMLElement): HTMLButtonElement => {
  const found = toast.querySelector<HTMLButtonElement>("button");
  if (found === null) throw new Error("Missing undo");
  return found;
};
const buttonByText = (root: HTMLElement, text: string): HTMLButtonElement => {
  const found = Array.from(root.querySelectorAll("button")).find((button) => button.textContent === text);
  if (found === undefined) throw new Error(`Missing ${text}`);
  return found;
};
const deleteTab = (root: HTMLElement, name: string): void => {
  buttonByLabel(root, `Menu of ${name}`).click();
  buttonByText(root, "Delete tab").click();
};
const fileInput = (root: HTMLElement): HTMLInputElement => {
  const input = root.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) throw new Error("Missing file input");
  return input;
};
const dispatchFiles = (input: HTMLInputElement, files: File[] | null): void => {
  Object.defineProperty(input, "files", { configurable: true, value: files });
  input.dispatchEvent(new Event("change"));
};
const nextOf = <T>(queue: T[]): Promise<T> => {
  const item = queue.shift();
  if (item === undefined) throw new Error("Empty queue");
  return Promise.resolve(item);
};

const stubDownloadDom = (): { blobs: Blob[]; revoked: string[]; links: { tag: string; href: string | null; download: string | null }[] } => {
  const [blobs, revoked, links]: [Blob[], string[], { tag: string; href: string | null; download: string | null }[]] = [[], [], []];
  const [prevCreate, prevRevoke] = [Object.getOwnPropertyDescriptor(URL, "createObjectURL"), Object.getOwnPropertyDescriptor(URL, "revokeObjectURL")];
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: Blob) => { blobs.push(blob); return `blob:test/${String(blobs.length)}`; } });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: (url: string) => { revoked.push(url); } });
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function record(this: HTMLAnchorElement) {
    links.push({ tag: this.tagName, href: this.getAttribute("href"), download: this.getAttribute("download") });
  });
  onTestFinished(() => {
    clickSpy.mockRestore();
    if (prevCreate !== undefined) Object.defineProperty(URL, "createObjectURL", prevCreate);
    if (prevRevoke !== undefined) Object.defineProperty(URL, "revokeObjectURL", prevRevoke);
  });
  return { blobs, revoked, links };
};

const fileInfo = (id: string): FileInfo => ({ id, name: `${id}.docx`, mimeType: "application/octet-stream", size: 3, updatedAt: "2026-09-29T12:00:00.000Z", updatedBy: { kind: "agent" } });
const makeFakeFiles = (results: { download?: CallResult<{ bytes: Uint8Array; mimeType: string; losses: string[] }>[]; put?: CallResult<FileInfo>[]; imported?: CallResult<DocImportResult>[] }): { files: Files; calls: FakeFileCalls } => {
  const calls: FakeFileCalls = { download: [], put: [], imported: [], deleted: [] };
  return {
    calls,
    files: {
      download: (params) => { calls.download.push(params); return nextOf(results.download ?? []); },
      put: (params) => { calls.put.push(params); return nextOf(results.put ?? []); },
      import: (params) => { calls.imported.push(params); return nextOf(results.imported ?? []); },
      delete: (id) => { calls.deleted.push(id); return Promise.resolve({ ok: true, value: undefined }); },
      get: unused, list: unused, export: unused,
    },
  };
};

test("[DOC-87] [DOC-88] file menu downloads the open tab with its name, losses and fault messages", async () => {
  const dom = stubDownloadDom();
  const { files, calls } = makeFakeFiles({
    download: [
      { ok: true, value: { bytes: new Uint8Array([104, 105]), mimeType: "text/markdown", losses: ["Lost note."] } },
      { ok: false, fault: { kind: "failure", failure: { error: "LimitExceeded", message: "Too big", requestId: "r1", retryable: false } } },
      { ok: false, fault: { kind: "closed" } },
    ],
  });
  const { element } = mountHarness({ tabs: [{ id: "budget", name: "Budget", order: 1 }], first: "budget", files });
  expect(element.querySelector('[role="group"][aria-label="File"] small')?.textContent).toBe("File");
  expect(buttonByLabel(element, "Import Word").textContent).toBe("Import");
  const input = fileInput(element);
  expect([input.getAttribute("accept"), input.getAttribute("hidden")]).toStrictEqual([".docx", ""]);

  buttonByLabel(element, "Download Markdown").click();
  await settle();
  expect(calls.download).toStrictEqual([{ format: "md", part: "budget" }]);
  expect([dom.blobs[0]?.type, dom.blobs[0]?.size]).toStrictEqual(["text/markdown", 2]);
  expect(dom.links).toStrictEqual([{ tag: "A", href: "blob:test/1", download: "Budget.md" }]);
  expect(dom.revoked).toStrictEqual(["blob:test/1"]);
  expect(element.querySelector(".toast")?.textContent).toBe("Downloaded Budget.md. Lost note.");

  await inTurn(["Too big", "That did not work. Try again."], async (expectedToast) => {
    buttonByLabel(element, "Download Markdown").click();
    await settle();
    expect(element.querySelector(".toast")?.textContent).toBe(expectedToast);
  });
});

test("[DOC-87] downloading a tab missing from the tab list falls back to Document", async () => {
  const dom = stubDownloadDom();
  const { files } = makeFakeFiles({ download: [{ ok: true, value: { bytes: new Uint8Array([65]), mimeType: "text/markdown", losses: [] } }] });
  const { element } = mountHarness({ tabs: [], first: "orphan", files });
  buttonByLabel(element, "Download Markdown").click();
  await settle();
  expect(dom.links[0]?.download).toBe("Document.md");
});

test("[DOC-89] importing a Word file uploads, imports, deletes temp file, opens the new tab and handles errors", async () => {
  const { files, calls } = makeFakeFiles({
    put: [
      { ok: true, value: fileInfo("f1") },
      { ok: false, fault: { kind: "failure", failure: { error: "InvalidParams", message: "Bad file", requestId: "r2", retryable: false } } },
      { ok: true, value: fileInfo("f3") },
    ],
    imported: [{ ok: true, value: { seq: 1, revision: 1, notices: ["Check tables."] } }, { ok: false, fault: { kind: "closed" } }],
  });
  const { element, followers } = mountHarness({ tabs: [], files });
  const input = fileInput(element);
  const clicked = vi.spyOn(input, "click");
  buttonByLabel(element, "Import Word").click();
  expect(clicked).toHaveBeenCalledTimes(1);

  dispatchFiles(input, null);
  dispatchFiles(input, []);
  await settle();
  expect(calls.put).toHaveLength(0);

  const file = new File([new Uint8Array([97, 98, 99])], "plan.docx");
  dispatchFiles(input, [file]);
  await settle();
  const [putCall, importCall] = [calls.put[0], calls.imported[0]];
  expect(putCall).toMatchObject({ name: "plan.docx", bytes: new Uint8Array([97, 98, 99]) });
  expect([importCall?.fileId, calls.deleted[0]]).toStrictEqual([putCall?.id, putCall?.id]);
  expect(followers.has(String(importCall?.id))).toBe(true);
  expect(toastOf(element).textContent).toBe("Imported plan.docx. Check tables.");

  dispatchFiles(input, [file]);
  await settle();
  expect([calls.imported.length, toastOf(element).textContent]).toStrictEqual([1, "Bad file"]);

  dispatchFiles(input, [file]);
  await settle();
  expect([followers.size, toastOf(element).textContent]).toStrictEqual([2, "That did not work. Try again."]);
});

test("[DOC-22] deleting a tab shows an undo toast that restores on click, resets timer on reuse and cleans up on close", () => {
  const { element, editor, timers, activeTimers, commits } = mountHarness({
    tabs: [{ id: "b1", name: "Budget", order: 1 }, { id: "b2", name: "Notes", order: 2 }, { id: "b3", name: "Drafts", order: 3 }, { id: "b4", name: "Extra", order: 4 }],
  });
  timers.advance(20_000);
  deleteTab(element, "Budget");
  const toast = toastOf(element);
  const undo = undoOf(toast);
  expect([toast.hidden, toast.textContent, undo.tagName, undo.getAttribute("type"), activeTimers()]).toStrictEqual([false, "Deleted “Budget”.Undo", "BUTTON", "button", 1]);

  undo.click();
  expect([toast.hidden, activeTimers(), commits.length]).toStrictEqual([true, 0, 2]);

  deleteTab(element, "Notes");
  timers.advance(5_000);
  deleteTab(element, "Drafts");
  timers.advance(5_000);
  expect([toast.hidden, activeTimers()]).toStrictEqual([false, 1]);

  timers.advance(5_000);
  expect([toast.hidden, activeTimers()]).toStrictEqual([true, 0]);

  deleteTab(element, "Extra");
  editor.close();
  expect([toast.isConnected, toast.hidden, activeTimers()]).toStrictEqual([false, true, 0]);
});

test("[DOC-22] [DOC-10] [DOC-11] editor marks initial and switched tab current and hides Page style for readers without files", () => {
  const { element } = mountHarness({ tabs: [{ id: "budget", name: "Budget", order: 1 }], first: "budget" });
  expect(element.querySelector('li[data-tab="budget"] button[aria-current="page"]')).not.toBeNull();
  element.querySelector<HTMLButtonElement>('li[data-tab="main"] button.tab')?.click();
  expect(element.querySelector('li[data-tab="main"] button[aria-current="page"]')).not.toBeNull();

  const reader = mounted("read");
  expect(buttonByLabel(reader.element, "Page style").hidden).toBe(true);
  expect(reader.element.querySelector('[aria-label="Page style"]')?.textContent).not.toContain("Stryker");
});

const replyTabs = async (host: ReturnType<typeof bench>["host"], tabs: Document[]): Promise<void> => {
  const lists = (await host.unread()).filter(({ method }) => method === LIST);
  await Promise.all(lists.map((heard) => host.reply(heard, { result: { documents: JSON.stringify(heard.params ?? null).includes(`"${TABS}"`) ? tabs : [], seq: 1 } })));
  await settle();
};

test("[DOC-22] [DOC-87] mountDocView opens the tab from the URL hash and wires the host file tools", async () => {
  const [prevHash, meta] = [window.location.hash, Object.assign(document.createElement("meta"), { name: "scripts-origin", content: "https://scripts.example" })];
  window.location.hash = "#budget"; document.head.append(meta);
  const [element, made] = [document.createElement("main"), bench()];
  document.body.append(element);
  onTestFinished(() => { window.location.hash = prevHash; meta.remove(); element.remove(); });
  const mounting = mountDocView(element, { ...made.ports, random: () => 0.5 });
  await made.host.answer(UI_INITIALIZE, initialized(CAPABILITY));
  await mounting;
  await replyTabs(made.host, toTabDocs([{ id: "budget", name: "Budget", order: 1 }]));

  expect(element.querySelector('[role="group"][aria-label="File"]')).not.toBeNull();
  expect(element.querySelector('li[data-tab="budget"] button[aria-current="page"]')).not.toBeNull();
});

test("[DOC-56] live binding ignores again-map changes when no spans exist and stops observing a tab left mid-save", () => {
  const editor = editing(["hello|"]);
  const before = editor.view.state;
  others(editor, (body) => { againOf(yjsOf(body)).set("k", "v"); });
  expect(editor.view.state).toBe(before);

  const harness = mountHarness({ tabs: [{ id: "budget", name: "Budget", order: 1 }] });
  const mainDoc = new Y.Doc();
  harness.followers.get(MAIN)?.reset(Y.encodeStateAsUpdate(mainDoc));
  harness.followers.get(MAIN)?.current(true);
  harness.editor.view.dispatch(harness.editor.view.state.tr.insertText("one", 1));
  harness.editor.flush();
  harness.element.querySelector<HTMLButtonElement>('li[data-tab="budget"] button.tab')?.click();
  harness.followers.get("budget")?.reset(Y.encodeStateAsUpdate(new Y.Doc()));
  harness.followers.get("budget")?.current(true);
  const beforeRemote = harness.editor.view.state;
  const known = Y.encodeStateVector(mainDoc);
  mainDoc.getText(TEXT).insert(0, "remote");
  harness.followers.get(MAIN)?.merge(Y.encodeStateAsUpdate(mainDoc, known));
  expect(harness.editor.view.state).toBe(beforeRemote);
});

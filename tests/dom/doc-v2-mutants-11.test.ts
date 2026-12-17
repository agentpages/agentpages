import type { Files } from "@agentpages/client";
import { Slice } from "prosemirror-model";
import type { Plugin } from "prosemirror-state";
import { expect, test, vi } from "vitest";
import { attrsOf, box, copied, type Editor, mounted, press, reset, selectBlock, type } from "../support/doc-editor.ts";
import { inputIn, tick } from "../support/v2-dom.ts";

const NO_FILE: Awaited<ReturnType<Files["get"]>> = { ok: false, fault: { kind: "timeout" } };
const nope = (): Promise<typeof NO_FILE> => Promise.resolve(NO_FILE);

const makeFiles = (put: Files["put"]): Files => ({
  get: nope,
  put,
  list: vi.fn<Files["list"]>(() => Promise.resolve({ ok: true, value: { files: [] } })),
  delete: nope,
  export: nope,
  download: nope,
  import: nope,
});

const fileMeta = ({ id, name, mimeType }: { id: string; name: string; mimeType: string }): Awaited<ReturnType<Files["put"]>> => ({
  ok: true,
  value: { id, name, mimeType, size: 3, updatedAt: "2026-01-01T00:00:00Z", updatedBy: { kind: "agent" } },
});

const pluginKeyOf = (plugin: Plugin): string => {
  const value: unknown = Reflect.get(plugin, "key");
  return typeof value === "string" ? value : "";
};

const picturesPluginOf = (editor: Editor): Plugin => {
  const found = editor.view.state.plugins.find((plugin) => pluginKeyOf(plugin).startsWith("pictures$"));
  if (found === undefined) throw new Error("Missing pictures plugin");
  return found;
};

const noop = (): void => {};

const deferred = <T>(): { promise: Promise<T>; resolve: (value: T) => void } => {
  let resolve: (value: T) => void = noop;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const pasteFiles = (editor: Editor, files?: File[]): void => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const clipboardData = { getData: (kind: string) => (kind === "text/plain" ? "p" : ""), files };
  box(editor).dispatchEvent(Object.assign(event, { clipboardData }));
};

const dropFiles = (editor: Editor, files?: File[]): boolean => {
  vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 1, inside: 0, affinity: 0 });
  const event = Object.assign(new MouseEvent("drop", { bubbles: true, cancelable: true }), { dataTransfer: { getData: () => "", files } });
  box(editor).dispatchEvent(event);
  return event.defaultPrevented;
};

const readyWithPut = (): { put: ReturnType<typeof vi.fn<Files["put"]>>; editor: Editor; plugin: Plugin } => {
  const put = vi.fn<Files["put"]>((spec) => Promise.resolve(fileMeta(spec)));
  const editor = mounted("write", { files: makeFiles(put) });
  reset(editor);
  return { put, editor, plugin: picturesPluginOf(editor) };
};

test("[DOC-45] picture plugin key, optional port, init state, and destroy cleanup", async () => {
  const withoutFiles = mounted("write");
  reset(withoutFiles);
  expect(withoutFiles.element.querySelector("input[type=file]")).toBeNull();

  const { editor, plugin } = readyWithPut();
  expect([pluginKeyOf(plugin).startsWith("pictures$"), plugin.getState(editor.view.state) !== undefined]).toStrictEqual([true, true]);

  const picker = inputIn(editor.element, "input[type=file]");
  const click = vi.spyOn(picker, "click");
  const removeSpy = vi.spyOn(picker, "remove");
  box(editor).focus();
  await type(editor, "hello");
  expect(click).toHaveBeenCalledTimes(0);

  await type(editor, " /picture");
  press(editor, "Enter");
  expect(click).toHaveBeenCalledTimes(1);

  await type(editor, "x");
  expect(click).toHaveBeenCalledTimes(1);

  editor.close();
  expect([editor.element.querySelector("input[type=file]"), removeSpy.mock.calls.length]).toStrictEqual([null, 1]);
});

test("[DOC-45] pasting and dropping pictures validates image type, builds id and alt, and handles missing payloads", async () => {
  const { put, editor, plugin } = readyWithPut();

  const nullPaste = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData: null });
  const nullDrop = Object.assign(new MouseEvent("drop", { bubbles: true, cancelable: true }), { dataTransfer: null });
  expect(plugin.props.handlePaste?.call(plugin, editor.view, nullPaste, Slice.empty)).toBe(false);
  expect(plugin.props.handleDrop?.call(plugin, editor.view, nullDrop, Slice.empty, false)).toBe(false);

  const textFile = new File(["hi"], "notes.txt", { type: "text/plain" });
  pasteFiles(editor, [textFile]);
  expect(editor.view.state.doc.child(0).textContent).toBe("p");
  expect(dropFiles(editor, [textFile])).toBe(false);
  expect(put).not.toHaveBeenCalled();

  const photo = new File([new Uint8Array([1, 2, 3])], "my.photo-name__1.png", { type: "image/png" });
  pasteFiles(editor, [photo]);
  await vi.waitFor(() => {
    expect(put).toHaveBeenCalledTimes(1);
    expect(editor.view.state.doc.childCount).toBe(2);
  });
  expect(editor.view.state.doc.child(0).textContent).toBe("p");
  expect(attrsOf(editor, 1)).toMatchObject({ file: "picture-07eus7ot", alt: "my.photo name 1" });

  const second = new File([new Uint8Array([4, 5])], "hero_shot.webp", { type: "image/webp" });
  expect(dropFiles(editor, [second])).toBe(true);
  await vi.waitFor(() => {
    expect(put).toHaveBeenCalledTimes(2);
  });
});

test("[DOC-45] failed uploads and uploads resolving after destroy do not insert pictures", async () => {
  const failing = vi.fn<Files["put"]>(() => Promise.resolve({ ok: false, fault: { kind: "failure", failure: { error: "LimitExceeded", message: "full", requestId: "r1", retryable: false } } }));
  const editor = mounted("write", { files: makeFiles(failing) });
  reset(editor);

  const img = new File([new Uint8Array([1])], "a.png", { type: "image/png" });
  pasteFiles(editor, [img]);
  await vi.waitFor(() => {
    expect(failing).toHaveBeenCalledTimes(1);
  });
  await tick();
  expect(editor.view.state.doc.child(0).type.name).toBe("textblock");

  const pending = deferred<Awaited<ReturnType<Files["put"]>>>();
  const slow = vi.fn<Files["put"]>(() => pending.promise);
  const closing = mounted("write", { files: makeFiles(slow) });
  reset(closing);

  pasteFiles(closing, [img]);
  await vi.waitFor(() => {
    expect(slow).toHaveBeenCalledTimes(1);
  });
  closing.close();
  pending.resolve(fileMeta({ id: "picture-00000b5e", name: "a.png", mimeType: "image/png" }));
  await tick();
  expect(closing.view.state.doc.child(0).type.name).toBe("textblock");
});

test("[DOC-45] picture schema serialization preserves data-kind and omits width style when width is null", () => {
  const editor = mounted("write");
  reset(editor);
  const { state } = editor.view;
  const plain = state.schema.node("picture", { id: "p1", file: "f1", alt: "Alt", caption: "Cap", width: null });
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, plain));
  selectBlock(editor, 0);

  const plainHtml = copied(editor, "text/html");
  expect(plainHtml).toContain('data-kind="picture"');
  expect(plainHtml).not.toContain("style=");

  const sized = editor.view.state.schema.node("picture", { id: "p2", file: "f2", alt: "Alt", caption: "Cap", width: 240 });
  editor.view.dispatch(editor.view.state.tr.replaceWith(0, editor.view.state.doc.content.size, sized));
  selectBlock(editor, 0);
  expect(copied(editor, "text/html")).toContain('style="width: 240px;"');
});

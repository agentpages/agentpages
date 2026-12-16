import type { CallResult, Files } from "@agentpages/client";
import type { FrameOpening } from "@agentpages/host";
import type { FileInfo } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import { expect, test, vi } from "vitest";
import { aloneStoring, seeded, type Typist } from "../support/doc-company.ts";
import { box, type Editor, mounted, press, reset, type } from "../support/doc-editor.ts";

type FileOutcome = CallResult<{ file: FileInfo; bytes: Uint8Array }>;

const SALES = "https://pages.test/p/sales#secret";

const NO_FILE: CallResult<never> = { ok: false, fault: { kind: "timeout" } };

const refuseFile = (): Promise<CallResult<never>> => Promise.resolve(NO_FILE);

const opening = (url: string): Promise<FrameOpening> =>
  url === SALES
    ? Promise.resolve({ page: { title: "Sales", access: "link-read", version: 1 }, access: "read", src: "https://page-2.pages.test/" })
    : Promise.resolve({ error: "Forbidden" });

const tick = async (): Promise<void> => { await Promise.resolve(); await new Promise((done) => { setTimeout(done, 0); }); };

const nodeIn = (root: ParentNode, selector: string): HTMLElement => {
  const el = root.querySelector(selector);
  if (el instanceof HTMLElement) return el;
  throw new TypeError(`Expected ${selector}`);
};

const formIn = (root: ParentNode, selector: string): HTMLFormElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLFormElement)) throw new TypeError(`Expected ${selector}`);
  return found;
};

const fieldIn = (root: ParentNode, selector: string): HTMLInputElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLInputElement)) throw new TypeError(`Expected ${selector}`);
  return found;
};

const buttonIn = (root: ParentNode, selector: string): HTMLButtonElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLButtonElement)) throw new TypeError(`Expected ${selector}`);
  return found;
};

const imageIn = (root: ParentNode, selector: string): HTMLImageElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLImageElement)) throw new TypeError(`Expected ${selector}`);
  return found;
};

const openAskAt = async (person: Typist["opened"], at: number): Promise<HTMLFormElement> => {
  box(person).focus();
  person.view.dispatch(person.view.state.tr.setSelection(TextSelection.create(person.view.state.doc, at)));
  await type(person, "/page");
  press(person, "Enter");
  await Promise.resolve();
  return formIn(person.element, "form.embed-ask");
};

const pngOutcome = (id: string, bytes: number[]): FileOutcome => ({
  ok: true,
  value: {
    file: { id, name: `${id}.png`, mimeType: "image/png", size: bytes.length, updatedAt: "2026-01-01T00:00:00.000Z", updatedBy: { kind: "agent" } },
    bytes: new Uint8Array(bytes),
  },
});

const makeFiles = (get: (id: string) => Promise<FileOutcome>): Files => ({
  get,
  put: refuseFile,
  list: refuseFile,
  delete: refuseFile,
  export: refuseFile,
  download: refuseFile,
  import: refuseFile,
});

const readyWith = (files: Files): Editor => {
  const editor = mounted("write", { files });
  reset(editor);
  return editor;
};

const putPicture = (editor: Editor, attrs: Record<string, unknown>): void => {
  const { state } = editor.view;
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node("picture", attrs)));
};

const hostedPerson = async (seed: number): Promise<Typist["opened"]> => {
  const live = await aloneStoring(seeded(seed), { opening });
  const person = live.people[0]?.opened;
  if (person === undefined) throw new Error("Missing hosted editor.");
  return person;
};

const barInputs = (figure: HTMLElement): [HTMLInputElement, HTMLInputElement] => {
  const [alt, caption] = [...figure.querySelectorAll<HTMLInputElement>(".picture-bar input")];
  if (alt === undefined || caption === undefined) throw new Error("Missing picture inputs.");
  return [alt, caption];
};

const barButtons = (figure: HTMLElement): [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement] => {
  const [left, centre, right] = [...figure.querySelectorAll<HTMLButtonElement>(".picture-bar button")];
  if (left === undefined || centre === undefined || right === undefined) throw new Error("Missing align buttons.");
  return [left, centre, right];
};

test("[DOC-54] embed insert registers plugin key, focuses input, validates and trims URL, and returns focus", async () => {
  const person = await hostedPerson(21);

  expect(Object.keys(person.view.state).some((name) => name.startsWith("embed-insert$"))).toBe(true);

  const form = await openAskAt(person, 1);
  const input = fieldIn(form, "input");
  const button = buttonIn(form, "button");

  expect(document.activeElement).toBe(input);
  expect([input.type, input.placeholder, input.required, input.getAttribute("aria-label"), button.textContent]).toStrictEqual([
    "url",
    "The link of a page",
    true,
    "The link of a page",
    "Show",
  ]);

  input.value = "not-a-link";
  const badSubmit = new Event("submit", { cancelable: true });
  form.dispatchEvent(badSubmit);
  expect(badSubmit.defaultPrevented).toBe(true);
  expect(person.element.querySelector("form.embed-ask")).not.toBeNull();

  input.value = `  ${SALES}  `;
  form.dispatchEvent(new Event("submit", { cancelable: true }));
  expect(person.element.querySelector("form.embed-ask")).toBeNull();
  expect(person.view.state.doc.child(0).attrs.url).toBe(SALES);
  expect(document.activeElement).toBe(box(person));
});

test("[DOC-54] embed insert maps across edits, stops widget events, ignores selection, closes on Escape, and handles missing block", async () => {
  const person = await hostedPerson(22);
  const { state } = person.view;
  const two = [
    state.schema.node("textblock", { id: "a1", kind: "paragraph" }, state.schema.text("first")),
    state.schema.node("textblock", { id: "a2", kind: "paragraph" }),
  ];
  person.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, two));

  const form = await openAskAt(person, person.view.state.doc.child(0).nodeSize + 1);
  const input = fieldIn(form, "input");

  person.view.dispatch(person.view.state.tr.insertText("X", 1));
  expect(person.element.querySelector("form.embed-ask")).not.toBeNull();

  const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  input.dispatchEvent(enter);
  expect(enter.defaultPrevented).toBe(false);
  expect(person.view.state.doc.childCount).toBe(2);

  person.view.dispatch(person.view.state.tr.setSelection(TextSelection.create(person.view.state.doc, 1)));
  box(person).focus();
  getSelection()?.collapse(form, 0);
  document.dispatchEvent(new Event("selectionchange"));
  await tick();
  expect(person.view.state.selection.from).toBe(1);

  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  expect(person.element.querySelector("form.embed-ask")).toBeNull();

  const staleForm = await openAskAt(person, person.view.state.doc.child(0).nodeSize + 1);
  const staleInput = fieldIn(staleForm, "input");
  const { doc } = person.view.state;
  person.view.dispatch(person.view.state.tr.delete(doc.child(0).nodeSize, doc.content.size));
  staleInput.value = SALES;
  expect(() => {
    staleForm.dispatchEvent(new Event("submit", { cancelable: true }));
  }).not.toThrow();
  expect(person.view.state.doc.child(0).type.name).toBe("textblock");
});

const openPicture = async (): Promise<{ editor: Editor; figure: HTMLElement }> => {
  const editor = readyWith(makeFiles((id) => Promise.resolve(pngOutcome(id, [137, 80, 78, 71]))));
  putPicture(editor, { id: "p1", file: "pic-a", alt: "A dot", caption: "", width: null, align: null });
  await tick();
  return { editor, figure: nodeIn(editor.element, "figure[data-kind=picture]") };
};

test("[DOC-45] [DOC-53] picture view exposes controls, alignment, and caption visibility", async () => {
  const { editor, figure } = await openPicture();
  const figcaption = nodeIn(figure, "figcaption");
  const [left, centre, right] = barButtons(figure);
  const [altInput, captionInput] = barInputs(figure);

  expect(figure.dataset.file).toBe("pic-a");
  expect(figcaption.hidden).toBe(true);
  expect([left, centre, right].map(({ type: kind, textContent }) => [kind, textContent])).toStrictEqual([
    ["button", "Left"],
    ["button", "Centre"],
    ["button", "Right"],
  ]);
  expect([altInput.getAttribute("aria-label"), altInput.placeholder, altInput.value]).toStrictEqual(["Alt text", "Alt text", "A dot"]);
  expect([captionInput.getAttribute("aria-label"), captionInput.placeholder, captionInput.value]).toStrictEqual(["Caption", "Caption", ""]);

  right.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(figure.dataset.align).toBe("right");
  left.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(Object.hasOwn(figure.dataset, "align")).toBe(false);
  expect(editor.view.state.doc.child(0).attrs.align).toBeNull();

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "caption", "Shown"));
  expect(figcaption.hidden).toBe(false);
  expect(captionInput.value).toBe("Shown");
});

test("[DOC-53] picture view resizes via grip and clears width when reset to null", async () => {
  const { editor, figure } = await openPicture();
  const grip = nodeIn(figure, ".picture-grip");
  expect(grip.getAttribute("aria-hidden")).toBe("true");

  vi.spyOn(figure, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 200));
  grip.dispatchEvent(new PointerEvent("pointerdown", { clientX: 100, bubbles: true, cancelable: true }));
  globalThis.dispatchEvent(new PointerEvent("pointermove", { clientX: 160 }));
  globalThis.dispatchEvent(new PointerEvent("pointerup", { clientX: 160 }));
  expect(figure.style.width).toBe("360px");
  expect(editor.view.state.doc.child(0).attrs.width).toBe(360);

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "width", null));
  expect(figure.style.width).toBe("");
});

test("[DOC-45] picture view marks missing files, skips reload on non-file edits, ignores stale loads, and handles detached clicks", async () => {
  const waiters = new Map<string, (outcome: FileOutcome) => void>();
  const getSpy = vi.fn<(id: string) => Promise<FileOutcome>>((id) => new Promise<FileOutcome>((done) => { waiters.set(id, done); }));
  const editor = readyWith(makeFiles(getSpy));
  putPicture(editor, { id: "p1", file: "missing", alt: "One", caption: "", width: null, align: null });
  waiters.get("missing")?.(NO_FILE);
  await tick();

  const figure = nodeIn(editor.element, "figure[data-kind=picture]");
  const img = imageIn(figure, "img");
  expect(figure.dataset.missing).toBe("true");

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "alt", "Two"));
  await tick();
  expect(getSpy).toHaveBeenCalledTimes(1);

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "file", "slow"));
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "file", "fast"));
  waiters.get("fast")?.(pngOutcome("fast", [1, 2, 3]));
  await tick();
  expect(img.src).toBe("data:image/png;base64,AQID");

  waiters.get("slow")?.(pngOutcome("slow", [9, 9, 9]));
  await tick();
  expect(img.src).toBe("data:image/png;base64,AQID");

  const leftButton = buttonIn(figure, ".picture-bar button");
  const { state } = editor.view;
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node("textblock", { id: "p2", kind: "paragraph" })));
  expect(() => {
    leftButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }).not.toThrow();
});

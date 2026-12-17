import { mountDocView } from "@agentpages/doc";
import { AllSelection, TextSelection } from "prosemirror-state";
import { expect, onTestFinished, test } from "vitest";
import { bench } from "../support/client.ts";
import { agentAt, aloneStoring, seeded, together, type Typist } from "../support/doc-company.ts";
import { box, type } from "../support/doc-editor.ts";
import { atEnd, fence } from "../support/markdown.ts";
import { call, PAGE, uuid } from "../support/store.ts";

interface StoredFile {
  id: string;
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

const pause = (): Promise<void> => new Promise((done) => {
  setTimeout(done, 0);
});

const openEditor = async (seed: number): Promise<{
  editor: Typist["opened"];
  write: (markdown: string) => Promise<void>;
  put: (file: StoredFile) => Promise<void>;
  flush: () => Promise<void>;
}> => {
  const live = await aloneStoring(seeded(seed));
  const editor = live.people[0]?.opened;
  if (editor === undefined) throw new Error("Missing editor.");
  const writer = agentAt(live, 500 + seed);
  let seq = 910 + seed;
  const flush = async (): Promise<void> => {
    await live.rest();
    await pause();
  };
  return {
    editor,
    flush,
    write: async (markdown) => {
      await writer.edit(atEnd(markdown));
      await flush();
    },
    put: async ({ id, name, mimeType, bytes }) => {
      seq += 1;
      await call(live.target, ["files_put", { opId: uuid(seq), pageId: PAGE, id, name, mimeType, blob: Buffer.from(bytes).toString("base64") }]);
    },
  };
};

const queryAll = ({ element }: Typist["opened"], selector: string): Element[] => [...element.querySelectorAll(selector)];

const pictureOptionIn = async (editor: Typist["opened"]): Promise<Element | undefined> => {
  box(editor).focus();
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1)));
  await type(editor, "/picture");
  return queryAll(editor, "[role=option]").find(({ textContent }) => textContent.includes("Picture"));
};

const zoomedButtonOf = (editor: Typist["opened"]): HTMLButtonElement => {
  const button = editor.element.querySelector("figure[data-kind=picture] button.picture-zoom");
  if (!(button instanceof HTMLButtonElement)) throw new TypeError("No zoom button.");
  return button;
};

const plainPerson = async (): Promise<Typist["opened"]> => {
  const withoutFiles = await together({ viewers: [0], random: seeded(12) });
  const plain = withoutFiles.people[0]?.opened;
  if (plain === undefined) throw new Error("No editor.");
  return plain;
};

function fakeShowModal(this: HTMLDialogElement): void {
  this.open = true;
}

function fakeClose(this: HTMLDialogElement): void {
  this.open = false;
  this.dispatchEvent(new Event("close"));
}

const stubDialog = (): void => {
  const proto = HTMLDialogElement.prototype;
  const origShow: unknown = Reflect.get(proto, "showModal");
  const origClose: unknown = Reflect.get(proto, "close");
  proto.showModal = fakeShowModal;
  proto.close = fakeClose;
  onTestFinished(() => {
    Reflect.set(proto, "showModal", origShow);
    Reflect.set(proto, "close", origClose);
  });
};

test("[DOC-45] replacing a picture node with a paragraph replaces the picture view with the paragraph", async () => {
  const { editor, write, put } = await openEditor(11);
  await put({ id: "pic-1", name: "pic-1.png", mimeType: "image/png", bytes: new Uint8Array([137, 80, 78, 71]) });
  await write("![A dot](file:pic-1)");
  const { state } = editor.view;
  const paragraph = state.schema.node("textblock", { id: "p-new", kind: "paragraph" }, state.schema.text("Replaced"));
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.child(0).nodeSize, paragraph));

  expect(queryAll(editor, "figure[data-kind=picture]")).toStrictEqual([]);
  expect(editor.element.textContent).toContain("Replaced");
});

test("[DOC-41] mountDocView rejects when the document lacks a scripts-origin meta tag", async () => {
  const page = document.implementation.createHTMLDocument();
  const element = page.createElement("main");
  page.body.append(element);
  const { ports } = bench();

  await expect(mountDocView(element, { ...ports, random: Math.random })).rejects.toThrow(
    "The page does not say where its scripts are: publish it with docType.",
  );
});

test("[DOC-45] slash menu offers Picture with its icon only when file storage is available", async () => {
  const { editor } = await openEditor(13);
  const stored = await pictureOptionIn(editor);
  const unstored = await pictureOptionIn(await plainPerson());

  expect(stored?.querySelector("svg path")?.getAttribute("d")).toBe("M3 4h14v12H3zM3 13l4-4 4 4 2-2 4 4M13 7.5h.01");
  expect(unstored).toBeUndefined();
});

test("[DOC-45] clicking a picture zoom button opens a modal dialog with the image and closes it on click", async () => {
  stubDialog();
  const { editor, write, put } = await openEditor(14);
  await put({ id: "zoom-1", name: "zoom-1.png", mimeType: "image/png", bytes: new Uint8Array([137, 80, 78, 71]) });
  await write("![Sky](file:zoom-1)");
  const button = zoomedButtonOf(editor);
  button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const dialog = document.body.querySelector("dialog.zoomed");
  const zoomedImage = dialog?.querySelector("img");
  dialog?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

  expect([button.type, button.className, button.textContent]).toStrictEqual(["button", "picture-zoom", "Zoom"]);
  expect([dialog?.getAttribute("aria-label"), zoomedImage?.getAttribute("alt"), zoomedImage?.getAttribute("src")]).toStrictEqual([
    "Sky",
    "Sky",
    "data:image/png;base64,iVBORw==",
  ]);
  expect(document.body.querySelector("dialog.zoomed")).toBeNull();
});

test("[DOC-47] [DOC-48] chart data summary says Data and marks only numeric grid cells as numbers", async () => {
  const { editor, write } = await openEditor(15);
  await write(fence("chart", '{"mark": "bar", "x": "Quarter", "y": ["Revenue"]}\n\nQuarter,Revenue\nQ1,10\nQ2,12'));

  expect(queryAll(editor, ".drawn details summary").map(({ textContent }) => textContent)).toStrictEqual(["Data"]);
  expect(queryAll(editor, ".drawn details table.grid th").map(({ className }) => className)).toStrictEqual(["", ""]);
  expect(queryAll(editor, ".drawn details table.grid td").map(({ className }) => className)).toStrictEqual(["", "number", "", "number"]);
});

test("[DOC-48] [DOC-51] a chart reads CSV rows from a stored file and reports row errors from that file", async () => {
  const { editor, write, put } = await openEditor(16);
  const encoder = new TextEncoder();
  await put({ id: "good-csv", name: "good.csv", mimeType: "text/csv", bytes: encoder.encode("Quarter,Revenue\nQ1,10\nQ2,15") });
  await put({ id: "bad-csv", name: "bad.csv", mimeType: "text/csv", bytes: encoder.encode("Quarter,Revenue\nQ1,nope") });
  await write(fence("chart", '{"mark": "bar", "x": "Quarter", "y": ["Revenue"], "file": "good-csv"}'));
  const titles = queryAll(editor, ".chart .mark > title").map(({ textContent }) => textContent);
  await write(fence("chart", '{"mark": "bar", "x": "Quarter", "y": ["Revenue"], "file": "bad-csv"}'));
  const problems = queryAll(editor, ".drawn .problem").map(({ textContent }) => textContent);

  expect(titles).toStrictEqual(["Q1 · Revenue: 10", "Q2 · Revenue: 15"]);
  expect(problems).toStrictEqual(['Row 1, `Revenue`: "nope" is no number.']);
});

test("[DOC-43] [DOC-51] invalid CSV with multiple row errors joins them with newlines in the problem notice", async () => {
  const { editor, write, flush } = await openEditor(17);
  await write(fence("csv", "a,b\n1,2\n3,4"));
  const { state } = editor.view;
  editor.view.dispatch(state.tr.insertText("a,b\n1\n2", 1, state.doc.child(0).nodeSize - 1));
  await flush();

  expect(queryAll(editor, ".drawn .problem").map(({ textContent }) => textContent)).toStrictEqual([
    "Line 2 has 1 values, the first 2.\nLine 3 has 1 values, the first 2.",
  ]);
});

test("[DOC-51] selecting the whole document starting with a code block does not throw or mark it editing", async () => {
  const { editor, write } = await openEditor(18);
  await write(fence("csv", "a,b\n1,2"));
  const { state } = editor.view;
  editor.view.dispatch(state.tr.setSelection(new AllSelection(state.doc)));

  expect(queryAll(editor, "pre.editing")).toStrictEqual([]);
});

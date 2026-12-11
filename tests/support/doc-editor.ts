import { type Block, type DocLimits, mountDocEditor } from "@agentpages/doc";
import type { ViewerAccess } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { AllSelection, NodeSelection, type Selection, TextSelection } from "prosemirror-state";
import { onTestFinished } from "vitest";
import { before } from "./doc.ts";
import { type Bench, openedBy, read } from "./doc-session.ts";

const NO_RECT = { top: 0, bottom: 0, left: 0, right: 0 };

Object.assign(globalThis.Selection.prototype, { modify: () => {} });

Object.assign(Range.prototype,{ getClientRects: () => [], getBoundingClientRect: () => NO_RECT });

export interface Editor extends Bench {
  element: HTMLElement;
  /** The links the editor asked to open, in order. */
  links: string[];
}

/** An editor that has read nothing yet. */
export const mounted = (limits: Partial<DocLimits> = {}, access: ViewerAccess = "write"): Editor => {
  const element = document.createElement("main");
  document.body.append(element);
  const links: string[] = [];
  const openLink = (url: string): void => {
    links.push(url);
  };
  const bench = openedBy((ports) => mountDocEditor(element, { ...ports, access, openLink }), limits);
  onTestFinished(() => {
    bench.session.close();
    element.remove();
  });
  return { ...bench, element, links };
};

/** The element a person types in. */
export const box = ({ element }: Editor): HTMLElement => {
  const found = element.querySelector<HTMLElement>(".ProseMirror");
  if (found === null) throw new Error("There is no editor.");
  return found;
};

const CURSOR = /\|/gu;

/** The data of a block, by how its line begins. */
const KINDS: [string, Record<string, unknown>][] = [
  ["### ", { kind: "heading", level: 3 }],
  ["## ", { kind: "heading", level: 2 }],
  ["# ", { kind: "heading", level: 1 }],
  ["- ", { kind: "list-item", list: "bullet" }],
  ["1. ", { kind: "list-item", list: "ordered" }],
  ["> ", { kind: "quote" }],
  ["$ ", { kind: "code" }],
  ["---", { kind: "divider" }],
  ["", { kind: "paragraph" }],
];

interface Line {
  depth: number;
  kind: Record<string, unknown>;
  text: string;
}

const lineOf = (line: string): Line => {
  const trimmed = line.trimStart();
  const [start, kind] = KINDS.find(([begin]) => trimmed.startsWith(begin)) ?? ["", {}];
  return { depth: (line.length - trimmed.length) / 2, kind, text: trimmed.slice(start.length).replaceAll("\\n", "\n").replaceAll("\\t", "\t") };
};

const contentOf = ({ kind, text: marked }: Line): Record<string, unknown> => {
  const text = marked.replaceAll(CURSOR, "");
  if (kind.kind === "divider") return {};
  return kind.kind === "code" ? { text } : { content: text === "" ? [] : [{ text }] };
};

const blockOf = (lines: Line[], at: number): Block => {
  const { depth = 0, kind = {}, text = "" } = { ...lines[at] };
  const above = lines.slice(0, at).map((line) => line.depth).lastIndexOf(depth - 1);
  const parent = above === -1 ? null : `b${above + 1}`;
  return { id: `b${at + 1}`, data: { parent, index: `a${String.fromCodePoint(65 + at)}`, ...kind, ...contentOf({ depth, kind, text }) } };
};

const cursorsOf = (doc: Node, lines: Line[]): number[] =>
  lines.flatMap(({ text }, at) => [...text.matchAll(CURSOR)].map(({ index }, earlier) => before(doc, at) + 1 + index - earlier));

const select = ({ session }: Editor, selectionOf: (doc: Node) => Selection): void => {
  const { tr, doc } = session.editor();
  session.dispatch(tr.setSelection(selectionOf(doc)));
};

export const selectAll = (editor: Editor): void => {
  select(editor, (doc) => new AllSelection(doc));
};

/** Selects a whole block, as a click on a divider does. */
export const selectBlock = (editor: Editor, at: number): void => {
  select(editor, (doc) => NodeSelection.create(doc, before(doc, at)));
};

/**
 * The editor of a page with a block for each line. A line is indented by two spaces for each block it is under, begins
 * as Markdown does, or with `$` for code, and has `|` where the cursor is, or at either end of what is selected.
 */
export const editing = (written: string[], limits: Partial<DocLimits> = {}): Editor => {
  const editor = mounted(limits);
  const lines = written.map(lineOf);
  read(editor, lines.map((_line, at) => blockOf(lines, at)));
  box(editor).focus();
  const [anchor, head] = cursorsOf(editor.session.editor().doc, lines);
  if (anchor !== undefined) select(editor, (doc) => TextSelection.create(doc, anchor, head));
  return editor;
};

const startOf = ({ type, attrs }: Node): string => {
  const kind = type.name === "code-block" ? "code" : type.name;
  return KINDS.find(([, data]) => data.kind === kind && data.level === attrs.level && data.list === attrs.list)?.[0] ?? "?";
};

const withCursors = (text: string, at: number[]): string =>
  at.reduce((line, offset) => (offset >= 0 && offset <= text.length ? `${line.slice(0, offset)}|${line.slice(offset)}` : line), text);

/** The page of an editor, written as `editing` takes it. */
export const page = ({ session }: Editor): string[] => {
  const { doc, selection } = session.editor();
  const ends = selection instanceof TextSelection ? [...new Set([selection.to, selection.from])] : [];
  return doc.children.map((node, at) => {
    const text = withCursors(node.textContent, ends.map((pos) => (node.isTextblock ? pos - before(doc, at) - 1 : -1)));
    return `${"  ".repeat(Number(node.attrs.depth))}${startOf(node)}${text.replaceAll("\n", "\\n").replaceAll("\t", "\\t")}`;
  });
};

export const idsIn = ({ session }: Editor): string[] => session.editor().doc.children.map(({ attrs }) => String(attrs.id));

/** Presses a key: `Enter`, `Shift-Tab`, `Ctrl-b`. Returns whether the editor did something about it. */
export const press = (editor: Editor, name: string): boolean => {
  const held = name.split("-");
  const key = held.pop();
  return !box(editor).dispatchEvent(
    new KeyboardEvent("keydown", { key: String(key), shiftKey: held.includes("Shift"), ctrlKey: held.includes("Ctrl"), altKey: held.includes("Alt"), metaKey: held.includes("Meta"), bubbles: true, cancelable: true }),
  );
};

/** Changes the text at the cursor as a browser does, and lets the editor see it. */
const typeOne = (editor: Editor, character: string): Promise<void> => {
  const selection = getSelection();
  if (selection === null || selection.anchorNode === null) throw new Error("There is no cursor.");
  const { anchorNode, anchorOffset } = selection;
  if (anchorNode instanceof Text) {
    anchorNode.insertData(anchorOffset, character);
    selection.collapse(anchorNode, anchorOffset + character.length);
  } else {
    const text = document.createTextNode(character);
    anchorNode.insertBefore(text, anchorNode.childNodes[anchorOffset] ?? null);
    selection.collapse(text, character.length);
  }
  return Promise.resolve();
};

/** Types text, one character after another. */
export const type = async (editor: Editor, text: string): Promise<void> => {
  await Array.from(text).reduce(async (earlier, character) => {
    await earlier;
    await typeOne(editor, character);
    await Promise.resolve();
  }, Promise.resolve());
};

/** Pastes what another app put on the clipboard. */
export const paste = (editor: Editor, { html = "", text = "" }: { html?: string; text?: string }): void => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const clipboardData = { getData: (kind: string) => ({ "text/html": html, "text/plain": text })[kind] ?? "" };
  box(editor).dispatchEvent(Object.assign(event, { clipboardData }));
};

/** Copies what is selected, and returns it as HTML. */
export const copied = (editor: Editor): string => {
  const data = new Map<string, string>();
  const clipboardData = { clearData: () => {}, setData: (kind: string, value: string) => data.set(kind, value) };
  box(editor).dispatchEvent(Object.assign(new Event("copy", { bubbles: true, cancelable: true }), { clipboardData }));
  return String(data.get("text/html"));
};

/** What the person is told. */
export const told = ({ element }: Editor): string | null | undefined => element.querySelector("[role=status]")?.textContent;

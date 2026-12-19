import type { LiveFollower } from "@agentpages/client";
import { type DocEditor, type EditorPorts, mountDocEditor } from "@agentpages/doc";
import type { Node } from "prosemirror-model";
import { AllSelection, NodeSelection, type Selection, TextSelection } from "prosemirror-state";
import { onTestFinished } from "vitest";
import * as Y from "yjs";
import { linesIn, textIn } from "./body.ts";
import { type ManualTimers, manualTimers, SCRIPTS_ORIGIN } from "./bridge.ts";
import { accepted, fakeLive, refusedWith, type Sent } from "./fake-live.ts";
import { CURSOR, KINDS, type Line, lineOf, write } from "./written.ts";

/** The most bytes of an update that the Store of an editor takes. */
export const MAX_UPDATE_BYTES = 20_000;

/** An editor whose Store is the test. */
export interface Editor extends DocEditor {
  element: HTMLElement;
  timers: ManualTimers;
  /** The document as the Store has it: what was read and what was sent. */
  stored: Y.Doc;
  sent: Sent[];
  follower: () => LiveFollower;
  /** How often the document was asked for. */
  asked: () => number;
  /** How often it stopped following the document. */
  stopped: () => number;
  /** Says whether the saves are answered. */
  answering: (answered: boolean) => void;
  /** The links the editor asked to open, in order. */
  links: string[];
}

/** Who is at an editor: whether they can change the document, its files, its frames, and what they review it with. */
export type Sources = Partial<Pick<EditorPorts, "access" | "files" | "frames" | "threads" | "identity" | "scriptsOrigin">>;

/** An editor on the page until the test ends, with the first tab open. */
export const onPage = (ports: Omit<EditorPorts, "scriptsOrigin" | "first"> & { scriptsOrigin?: string }): DocEditor & { element: HTMLElement } => {
  const element = document.createElement("main");
  document.body.append(element);
  const editor = mountDocEditor(element, { scriptsOrigin: SCRIPTS_ORIGIN, ...ports, first: "main" });
  onTestFinished(() => {
    editor.close();
    element.remove();
  });
  return { ...editor, element };
};

/** An editor that has read nothing yet. */
export const mounted = (first: EditorPorts["access"] | Sources = {}, options: Omit<Sources, "access"> = {}): Editor => {
  const { access = "write", ...sources }: Sources = typeof first === "string" ? { access: first, ...options } : first;
  const [timers, { state, sent, followers, stopped, answering }] = [manualTimers(), fakeLive(MAX_UPDATE_BYTES)];
  let drawn = 0;
  const random = (): number => {
    drawn = (drawn * 48_271 + 11) % 2_147_483_647;
    return drawn / 2_147_483_647;
  };
  const links: string[] = [];
  const openLink = (url: string): void => {
    links.push(url);
  };
  const editor = onPage({ state, timers, random, access, openLink, ...sources });
  const follower = (): LiveFollower => {
    const last = followers.at(-1);
    if (last === undefined) throw new Error("Nothing is followed.");
    return last;
  };
  return { ...editor, timers, sent, stored: new Y.Doc(), follower, asked: () => followers.length, stopped, answering, links };
};

/** The element a person types in. */
export const box = ({ element }: Pick<Editor, "element">): HTMLElement => {
  const found = element.querySelector<HTMLElement>(".ProseMirror");
  if (found === null) throw new Error("There is no editor.");
  return found;
};

const before = (doc: Node, at: number): number => doc.children.slice(0, at).reduce((pos, { nodeSize }) => pos + nodeSize, 0);

const cursorsOf = (doc: Node, lines: Line[]): number[] =>
  lines.flatMap(({ text }, at) => [...text.matchAll(CURSOR)].map(({ index }, earlier) => before(doc, at) + 1 + index - earlier));

const select = ({ view }: Editor, selectionOf: (doc: Node) => Selection): void => {
  view.dispatch(view.state.tr.setSelection(selectionOf(view.state.doc)));
};

export const selectAll = (editor: Editor): void => {
  select(editor, (doc) => new AllSelection(doc));
};

/** Selects a whole block, as a click on a divider does. */
export const selectBlock = (editor: Editor, at: number): void => {
  select(editor, (doc) => NodeSelection.create(doc, before(doc, at)));
};

/** Lets the editor read the document as the Store has it, anew. */
export const reset = ({ follower, stored }: Editor): void => {
  follower().reset(Y.encodeStateAsUpdate(stored));
  follower().current(true);
};

/** Lets the editor read a document that others made after the one it shows was deleted. */
export const madeAgain = ({ follower }: Editor, written: string[]): void => {
  const doc = new Y.Doc();
  write(textIn(doc), written);
  follower().reset(Y.encodeStateAsUpdate(doc));
};

/** What others do to the document, as the editor hears of it. */
export const others = ({ follower, stored }: Editor, act: (body: Y.Text) => void): void => {
  const known = Y.encodeStateVector(stored);
  stored.transact(() => { act(textIn(stored)); });
  follower().merge(Y.encodeStateAsUpdate(stored, known));
};

/**
 * The editor of a page with a block for each line: `b1`, `b2` and so on. A line is indented by two spaces for each depth, begins
 * as Markdown does, or with `$` for code and `::` for a pending block, and has `|` where the cursor is, or at either end of what is selected.
 */
export const editing = (written: string[], sources: Sources = {}): Editor => {
  const editor = mounted(sources);
  const lines = written.map(lineOf);
  write(textIn(editor.stored), written);
  reset(editor);
  box(editor).focus();
  const [anchor, head] = cursorsOf(editor.view.state.doc, lines);
  if (anchor !== undefined) select(editor, (doc) => TextSelection.create(doc, anchor, head));
  return editor;
};

const startOf = ({ type, attrs }: Node): string => {
  const kind: unknown = type.name === "textblock" ? attrs.kind : type.name;
  return KINDS.find(([, data]) => data.kind === kind && (data.level ?? 1) === (attrs.level ?? 1) && (data.checked ?? false) === (attrs.checked ?? false))?.[0] ?? "?";
};

const withCursors = (text: string, at: number[]): string =>
  at.reduce((line, offset) => (offset >= 0 && offset <= text.length ? `${line.slice(0, offset)}|${line.slice(offset)}` : line), text);

/** The page of an editor, written as `editing` takes it. */
export const page = ({ view }: Pick<Editor, "view">): string[] => {
  const { doc, selection } = view.state;
  const ends = selection instanceof TextSelection ? [...new Set([selection.to, selection.from])] : [];
  return doc.children.map((node, at) => {
    const text = node.isTextblock ? withCursors(node.textContent, ends.map((pos) => pos - before(doc, at) - 1)) : String(node.attrs.intent ?? "");
    return `${"  ".repeat(Number(node.attrs.depth))}${startOf(node)}${text.replaceAll("\n", "\\n").replaceAll("\t", "\\t")}`;
  });
};

/** The text of a block with its styles. */
export const spansOf = ({ view }: Editor, at: number): unknown[] =>
  view.state.doc.child(at).children.map(({ text, marks }): unknown[] => [text].concat(marks.map(({ type, attrs }) => String(attrs.href ?? type.name))));

export const attrsOf = ({ view }: Editor, at: number): Record<string, unknown> => view.state.doc.child(at).attrs;

export const idsIn = ({ view }: Pick<Editor, "view">): string[] => view.state.doc.children.map(({ attrs }) => String(attrs.id));

/** Saves, and returns the text of the Store's document then. */
export const savedIn = (editor: Editor): string => {
  editor.flush();
  editor.sent.forEach(({ update }) => {
    Y.applyUpdate(editor.stored, update);
  });
  return linesIn(textIn(editor.stored)).join("\n");
};

/** Presses a key: `Enter`, `Shift-Tab`, `Ctrl-b`. Returns whether the editor did something about it. */
export const press = (editor: Pick<Editor, "element">, name: string): boolean => {
  const held = name.split("-");
  const key = held.pop();
  return !box(editor).dispatchEvent(
    new KeyboardEvent("keydown", { key: String(key), shiftKey: held.includes("Shift"), ctrlKey: held.includes("Ctrl"), altKey: held.includes("Alt"), metaKey: held.includes("Meta"), bubbles: true, cancelable: true }),
  );
};

/** Changes the text at the cursor as a browser does, and lets the editor see it. */
const typeOne = (character: string): Promise<void> => {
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
export const type = async (_editor: Pick<Editor, "element">, text: string): Promise<void> => {
  await Array.from(text).reduce(async (earlier, character) => {
    await earlier;
    await typeOne(character);
    await Promise.resolve();
  }, Promise.resolve());
};

/** Pastes what another app put on the clipboard. */
export const paste = (editor: Pick<Editor, "element">, { html = "", text = "" }: { html?: string; text?: string }): void => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const clipboardData = { getData: (kind: string) => ({ "text/html": html, "text/plain": text })[kind] ?? "" };
  box(editor).dispatchEvent(Object.assign(event, { clipboardData }));
};

/** Copies what is selected, and returns it as HTML, or as another kind. */
export const copied = (editor: Editor, kind = "text/html"): string => {
  const data = new Map<string, string>();
  const clipboardData = { clearData: () => {}, setData: (said: string, value: string) => data.set(said, value) };
  box(editor).dispatchEvent(Object.assign(new Event("copy", { bubbles: true, cancelable: true }), { clipboardData }));
  return String(data.get(kind));
};

/** What the person is told. */
export const told = ({ element }: Pick<Editor, "element">): string | null | undefined => element.querySelector("[role=status]")?.textContent;

/** An editor in which `b` was typed after `a`, and is on its way. */
export const saving = async (): Promise<Editor> => {
  const editor = editing(["a|"]);
  await type(editor, "b");
  editor.flush();
  return editor;
};

/** The Store takes the last save. */
export const answered = async ({ sent }: Editor): Promise<void> => {
  await sent.at(-1)?.answer(accepted);
};

/** Saves, and the Store refuses. */
export const refused = async (editor: Editor, error: "InvalidParams" | "LimitExceeded" | "Forbidden"): Promise<void> => {
  editor.flush();
  await editor.sent.at(-1)?.answer(refusedWith(error));
};

/** Removes the first block. */
export const removeFirst = ({ view }: Editor): void => { view.dispatch(view.state.tr.delete(0, view.state.doc.child(0).nodeSize)); };

/** Types a `z` at the end of the last block. */
export const typeLast = ({ view }: Editor): void => { view.dispatch(view.state.tr.insertText("z", view.state.doc.content.size - 1)); };

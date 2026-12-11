import type { Live, LiveFollower, Outcome, State } from "@agentpages/client";
import type { Commit } from "@agentpages/protocol";
import { type DocEditor, mountDocEditor } from "@agentpages/doc";
import { FRAGMENT, schema } from "@agentpages/prose";
import { prosemirrorJSONToYXmlFragment } from "@tiptap/y-tiptap";
import type { Node } from "prosemirror-model";
import { AllSelection, NodeSelection, type Selection, TextSelection } from "prosemirror-state";
import { onTestFinished } from "vitest";
import * as Y from "yjs";
import { type ManualTimers, manualTimers } from "./bridge.ts";

const NO_RECT = { top: 0, bottom: 0, left: 0, right: 0 };

Object.assign(Range.prototype, { getClientRects: () => [], getBoundingClientRect: () => NO_RECT });

/** What the editor asked the Store to merge, and how the Store answered. */
export interface Sent {
  update: Uint8Array;
  answer: (outcome: Outcome<Commit>) => Promise<void>;
}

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
}

interface FakeLive {
  live: Live;
  sent: Sent[];
  followers: LiveFollower[];
}

const fakeLive = (): FakeLive => {
  const [sent, followers]: [Sent[], LiveFollower[]] = [[], []];
  const refuse = (): Promise<never> => Promise.reject(new Error("An editor reads no history."));
  const live: Live = {
    follow: (to) => {
      followers.push(to);
      return () => {};
    },
    merge: (update) =>
      new Promise((resolve) => {
        sent.push({
          update,
          answer: async (outcome) => {
            resolve(outcome);
            await Promise.resolve();
            await Promise.resolve();
          },
        });
      }),
    history: refuse,
    at: refuse,
  };
  return { live, sent, followers };
};

const refusing = (): never => {
  throw new Error("An editor only uses its live document.");
};

const stateWith = (live: Live): State => ({ get: refusing, list: refusing, commit: refusing, watchUnsent: refusing, follow: refusing, live: () => live });

/** An editor that has read nothing yet. */
export const mounted = (): Editor => {
  const element = document.createElement("main");
  document.body.append(element);
  const [timers, { live, sent, followers }] = [manualTimers(), fakeLive()];
  let drawn = 0;
  const random = (): number => {
    drawn = (drawn * 48_271 + 11) % 2_147_483_647;
    return drawn / 2_147_483_647;
  };
  const editor = mountDocEditor(element, { state: stateWith(live), timers, random });
  onTestFinished(() => {
    editor.close();
    element.remove();
  });
  const follower = (): LiveFollower => {
    const last = followers.at(-1);
    if (last === undefined) throw new Error("Nothing is followed.");
    return last;
  };
  return { ...editor, element, timers, sent, stored: new Y.Doc(), follower, asked: () => followers.length };
};

/** The element a person types in. */
export const box = ({ element }: Pick<Editor, "element">): HTMLElement => {
  const found = element.querySelector<HTMLElement>(".ProseMirror");
  if (found === null) throw new Error("There is no editor.");
  return found;
};

const CURSOR = /\|/gu;

/** The attributes of a block, by how its line begins. */
const KINDS: [string, Record<string, unknown>][] = [
  ...[6, 5, 4, 3, 2, 1].map((level): [string, Record<string, unknown>] => [`${"#".repeat(level)} `, { kind: "heading", level }]),
  ["- ", { kind: "bullet" }],
  ["1. ", { kind: "ordered" }],
  ["[ ] ", { kind: "check" }],
  ["[x] ", { kind: "check", checked: true }],
  ["> ", { kind: "quote" }],
  ["$ ", { kind: "code" }],
  ["---", { kind: "divider" }],
  ["::", { kind: "pending" }],
  ["", { kind: "paragraph" }],
];

interface Line {
  depth: number;
  attrs: Record<string, unknown>;
  text: string;
}

const lineOf = (line: string): Line => {
  const trimmed = line.trimStart();
  const [start, attrs] = KINDS.find(([begin]) => trimmed.startsWith(begin)) ?? ["", {}];
  return { depth: (line.length - trimmed.length) / 2, attrs, text: trimmed.slice(start.length).replaceAll("\\n", "\n").replaceAll("\\t", "\t") };
};

/** A block as another editor has it. */
const blockOf = ({ depth, attrs, text }: Line, at: number): object => {
  const letters = text.replaceAll(CURSOR, "");
  const place = { id: `b${at + 1}`, depth };
  if (attrs.kind === "divider") return { type: "divider", attrs: place };
  if (attrs.kind === "pending") return { type: "pending", attrs: { ...place, intent: text } };
  return { type: "textblock", attrs: { ...place, ...attrs }, content: letters === "" ? [] : [{ type: "text", text: letters }] };
};

/** Writes blocks into a live document, each text with its one `XmlText`. */
export const write = (body: Y.XmlFragment, lines: string[]): void => {
  prosemirrorJSONToYXmlFragment(schema, { type: "doc", content: lines.map(lineOf).map(blockOf) }, body);
  body.toArray().forEach((block) => {
    if (block instanceof Y.XmlElement && block.nodeName === "textblock" && block.length === 0) block.insert(0, [new Y.XmlText()]);
  });
};

export const before = (doc: Node, at: number): number => doc.children.slice(0, at).reduce((pos, { nodeSize }) => pos + nodeSize, 0);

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

/** Selects from one position to another. */
export const selectFrom = (editor: Editor, ...[from, to]: [number, number]): void => {
  select(editor, (doc) => TextSelection.create(doc, from, to));
};

/** Lets the editor read the document as the Store has it, anew. */
export const reset = ({ follower, stored }: Editor): void => {
  follower().reset(Y.encodeStateAsUpdate(stored));
  follower().current(true);
};

/** What others do to the document, as the editor hears of it. */
export const others = ({ follower, stored }: Editor, act: (body: Y.XmlFragment) => void): void => {
  const known = Y.encodeStateVector(stored);
  stored.transact(() => { act(stored.getXmlFragment(FRAGMENT)); });
  follower().merge(Y.encodeStateAsUpdate(stored, known));
};

/**
 * The editor of a page with a block for each line: `b1`, `b2` and so on. A line is indented by two spaces for each depth, begins
 * as Markdown does, or with `$` for code and `::` for a pending block, and has `|` where the cursor is, or at either end of what is selected.
 */
export const editing = (written: string[]): Editor => {
  const editor = mounted();
  const lines = written.map(lineOf);
  write(editor.stored.getXmlFragment(FRAGMENT), written);
  reset(editor);
  box(editor).focus();
  const [anchor, head] = cursorsOf(editor.view.state.doc, lines);
  if (anchor !== undefined) select(editor, (doc) => TextSelection.create(doc, anchor, head));
  return editor;
};

const startOf = ({ type, attrs }: Node): string => {
  const kind = type.name === "textblock" ? attrs.kind : type.name;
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
  view.state.doc.child(at).children.map(({ text, marks }) => [text, ...marks.map(({ type, attrs }) => attrs.href ?? type.name)]);

export const attrsOf = ({ view }: Editor, at: number): Record<string, unknown> => view.state.doc.child(at).attrs;

export const idsIn = ({ view }: Editor): string[] => view.state.doc.children.map(({ attrs }) => String(attrs.id));

/** Saves, and returns the text of the Store's document then. */
export const savedIn = (editor: Editor): string => {
  editor.flush();
  editor.sent.forEach(({ update }) => {
    Y.applyUpdate(editor.stored, update);
  });
  return editor.stored.getXmlFragment(FRAGMENT).toArray().map((block) => block.toString().replaceAll(/<[^>]*>/gu, "")).join("\n");
};

export const OK: Outcome<Commit> = { ok: true, value: { seq: 1, at: "2026-01-01T00:00:00Z", by: { kind: "agent" }, opId: "op", changes: [] } };

/** Presses a key: `Enter`, `Shift-Tab`, `Ctrl-b`. Returns whether the editor did something about it. */
export const press = (editor: Pick<Editor, "element">, name: string): boolean => {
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

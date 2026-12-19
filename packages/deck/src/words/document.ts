import { documentIn, proseOf, rewritten, schema, type StrayIn, writtenAndSaid } from "@agentpages/prose";
import { ID_PATTERN, type LiveModel } from "@agentpages/protocol";
import { Mark, type Node } from "prosemirror-model";
import * as Y from "yjs";
import { blocksFor } from "./blocks.js";
import { isWordsForm, MAX_DEPTH, type WordsForm } from "./forms.js";
import { isLook } from "./look.js";

const MARKS = new Set(["bold", "italic", "underline", "strike", "code", "script", "link", "look"]);

const KINDS: ReadonlySet<unknown> = new Set(["paragraph", "bullet", "ordered"]);

const anything = (): boolean => true;

const isClasses = (value: unknown): boolean => value === null || (typeof value === "string" && value.split(" ").every((name) => ID_PATTERN.test(name)));

/** What the words of a slide can have, and which values of it. */
const ATTRIBUTES: Readonly<Record<string, Readonly<Record<string, (value: unknown) => boolean>>>> = {
  textblock: { id: anything, kind: (kind) => KINDS.has(kind), depth: (depth) => Number(depth) <= MAX_DEPTH, look: isLook },
  table: { id: anything, header: (header) => header === false },
  row: { id: anything },
  cell: { column: anything, colspan: anything, rowspan: anything, header: anything, classes: isClasses, look: isLook },
  end: {},
  doc: {},
};

const strayInNode = (node: Node): string | undefined => {
  const { name: type } = node.type;
  const allowed = ATTRIBUTES[type];
  if (allowed === undefined) return type;
  const blank = new Map(Object.entries<unknown>(node.type.create().attrs));
  const stray = Object.entries<unknown>(node.attrs).find(([name, value]) => !(allowed[name]?.(value) ?? value === blank.get(name)));
  return stray && `${type} whose ${stray.join(" is ")}`;
};

const strayInMark = ({ type: { name }, attrs: { css = null } }: Mark): string | undefined => {
  if (!MARKS.has(name)) return `mark ${name}`;
  return isLook(css) ? undefined : `look ${String(css)}`;
};

/** What the words of a slide have not. */
const strayInWords: StrayIn = (read) => (read instanceof Mark ? strayInMark(read) : strayInNode(read));

/** What a document of words reads as. */
export const readWords = (yjs: Y.Doc): Node => documentIn(yjs);

/** Makes a copy of a document say something. Whatever it says already stays what it is, and so merges with what others write. */
export const writeWords = (yjs: Y.Doc, { form, random }: { form: WordsForm; random: () => number }): void => {
  const was = readWords(yjs);
  const now = rewritten(was, { blocks: blocksFor(form), random });
  yjs.transact(() => {
    writtenAndSaid(yjs, [was, now]);
  });
};

/** What a document would read as that says something. */
export const asWords = (form: WordsForm): Node => schema.node("doc", null, blocksFor(form));

/** The model of what an element says in words, and of the notes of a slide. Its edits are what a document is to say. Words hold no threads. */
export const wordsModel: LiveModel = proseOf({
  strayIn: strayInWords,
  edit: (was, { edit: form, random }) => {
    if (!isWordsForm(form)) return { ok: false, refusal: { error: "InvalidParams", message: "This is nothing that an element can say in words." } };
    const now = rewritten(was, { blocks: blocksFor(form), random });
    return { ok: true, value: { now, write: (yjs) => { writtenAndSaid(yjs, [was, now]); }, answer: null } };
  },
  read: (now) => ({ ok: true, value: now.toJSON() }),
  anchors: () => ({}),
});

import { LINK_PATTERN, type MarkName } from "@agentpages/prose";
import { InputRule, inputRules } from "prosemirror-inputrules";
import type { Attrs } from "prosemirror-model";
import type { EditorState, Plugin, Transaction } from "prosemirror-state";
import { depthOf, isCode, isKind, isParagraph, reshape, selectedBlock, shape } from "./schema/blocks.js";
import { schema } from "./schema/schema.js";

/** What was typed: the match, and where it starts and ends in the document, which lacks the last letter. */
interface Typed {
  state: EditorState;
  match: RegExpMatchArray;
  start: number;
  end: number;
}

const rule = (pattern: RegExp, act: (typed: Typed) => Transaction | null): InputRule =>
  new InputRule(pattern, (state, ...[match, start, end]) => act({ state, match, start, end }));

/** Makes a paragraph that starts with `pattern` a block of another kind, and for a task a bullet too. */
const turning = (pattern: RegExp, shapeOf: (typed: Typed) => Attrs): InputRule =>
  rule(pattern, (typed) => {
    const { state, start, end } = typed;
    const $start = state.doc.resolve(start);
    const attrs = shapeOf(typed);
    if (!isParagraph($start.parent) && !(attrs.kind === "check" && isKind($start.parent, "bullet"))) return null;
    return reshape(state.tr.delete(start, end), { pos: $start.before(), attrs });
  });

/** A numbered list starts at the number typed, unless it goes on with the one above. */
const numbered = ({ state, match: [typed], start }: Typed): Attrs => {
  const number = Number(/\d+/u.exec(typed)?.[0]);
  const $start = state.doc.resolve(start);
  const above = state.doc.maybeChild($start.index(0) - 1);
  const goesOn = above !== null && isKind(above, "ordered") && depthOf(above) === depthOf($start.parent);
  return shape("ordered", { start: number === 1 || goesOn ? null : number });
};

/** Puts a divider in place of the dashes. Some systems make two of them one long dash. */
const DIVIDER = rule(/^(?:---|—-)$/u, ({ state: { doc, tr }, start, end }) => {
  const $start = doc.resolve(start);
  if (!isParagraph($start.parent)) return null;
  return tr.delete(start, end).insert($start.before(), schema.nodes.divider.create({ depth: depthOf($start.parent) }));
});

const canStyle = ({ state, start, end }: Typed): boolean => !isCode(selectedBlock(state)) && !state.doc.rangeHasMark(start, end, schema.marks.code);

/** Styles the words between two runs of a sign. */
const styling = (pattern: RegExp, name: MarkName): InputRule =>
  rule(pattern, (typed) => {
    const { state, match, start, end } = typed;
    const [whole, , words = ""] = match;
    if (!canStyle(typed)) return null;
    const sign = (whole.length - words.length) / 2;
    const mark = schema.marks[name];
    return state.tr
      .delete(end - sign + 1, end)
      .delete(start, start + sign)
      .addMark(start, start + words.length, mark.create())
      .removeStoredMark(mark);
  });

/** Makes an address a link once something is typed after it. */
const LINKING = rule(/(https?:\/\/\S*[\w/])([.,;:!?)]*)\s$/u, (typed) => {
  const { state, match, start, end } = typed;
  const [, address = ""] = match;
  if (!canStyle(typed) || !LINK_PATTERN.test(address) || state.doc.rangeHasMark(start, end, schema.marks.link)) return null;
  return state.tr.addMark(start, start + address.length, schema.marks.link.create({ href: address })).insertText(match.input?.at(-1) ?? "", end);
});

/** What typing Markdown does. */
export const markdown = (): Plugin =>
  inputRules({
    rules: [
      turning(/^#{1,6} $/u, ({ match: [typed] }) => shape("heading", { level: typed.length - 1 })),
      turning(/^\[ ?\] $/u, () => shape("check")),
      turning(/^\[[xX]\] $/u, () => shape("check", { checked: true })),
      turning(/^[-*+] $/u, () => shape("bullet")),
      turning(/^\d{1,6}[.)] $/u, numbered),
      turning(/^> $/u, () => shape("quote")),
      turning(/^```$/u, () => shape("code")),
      DIVIDER,
      styling(/(\*\*|__)([^\s*_](?:[^*_]*[^\s*_])?)\1$/u, "bold"),
      styling(/(?<![\w*_])(\*|_)([^\s*_](?:[^*_]*[^\s*_])?)\1$/u, "italic"),
      styling(/(~~)([^\s~](?:[^~]*[^\s~])?)\1$/u, "strike"),
      styling(/(`)([^`]+)\1$/u, "code"),
      LINKING,
    ],
  });

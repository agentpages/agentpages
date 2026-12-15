import type { DocOp, DocStyles } from "@agentpages/protocol";
import { Mark, type MarkType, type Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { type Block, blocksOf, endOf, isKind, wholes } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { textsAmong } from "../model/tables/grid.js";
import { LINK_PATTERN, schema } from "../model/schema.js";
import type { LetterRange, OpChange } from "./change.js";
import { hitOf, namedIn } from "./target.js";

type Format = Extract<DocOp, { op: "format" }>;

/** The words of blocks of text, but for code. */
const wordsIn = (blocks: readonly Block[]): LetterRange[] =>
  textsAmong(blocks).filter(({ node }) => node.isTextblock && !isKind(node, "code")).map((block) => ({ from: block.pos + 1, to: endOf(block) - 1 }));

const rangesOf = (doc: Node, target: Format["target"]): LetterRange[] => {
  const blocks = blocksOf(doc);
  if ("find" in target) return [hitOf(blocks, target)].filter(({ block }) => !isKind(block.node, "code"));
  return wordsIn("root" in target ? blocks : wholes(blocks, namedIn(blocks, target.blocks)));
};

const linkTo = (href: string): Mark => {
  if (!LINK_PATTERN.test(href)) throw new Refused("bad_link", { message: "A link must start with https://, http://, mailto: or #. Nothing else can be followed." });
  return schema.mark("link", { href });
};

/** The styles to put on, and those to take away. */
const stylesOf = ({ bold, italic, underline, strike, code, highlight, color, link }: DocStyles): (Mark | MarkType)[] => {
  const plain: [MarkType, boolean | undefined][] = [
    [schema.marks.bold, bold],
    [schema.marks.italic, italic],
    [schema.marks.underline, underline],
    [schema.marks.strike, strike],
    [schema.marks.code, code],
  ];
  const colored: [MarkType, string | false | undefined][] = [
    [schema.marks.highlight, highlight],
    [schema.marks.color, color],
  ];
  return [
    ...plain.flatMap(([type, isOn]) => (isOn === undefined ? [] : [isOn ? type.create() : type])),
    ...colored.flatMap(([type, shade]) => (shade === undefined ? [] : [shade === false ? type : type.create({ color: shade })])),
    ...(link === undefined ? [] : [link === false ? schema.marks.link : linkTo(link)]),
  ];
};

const restyled = (edit: Transform, { from, to, style }: LetterRange & { style: Mark | MarkType }): void => {
  if (style instanceof Mark) edit.addMark(from, to, style);
  else edit.removeMark(from, to, style);
};

const restyledIn = (ranges: readonly LetterRange[], op: DocStyles): OpChange => {
  const styles = stylesOf(op);
  return {
    reach: ranges,
    splices: [],
    notices: [],
    restyle: (edit) => {
      for (const range of ranges) for (const style of styles) restyled(edit, { ...range, style });
    },
  };
};

/** Styles the words of some blocks. */
export const styled = (blocks: readonly Block[], op: DocStyles): OpChange => restyledIn(wordsIn(blocks), op);

/** What a format does. Code has no style. */
export const formatted = (doc: Node, op: Format): OpChange => {
  const ranges = rangesOf(doc, op.target);
  if (ranges.length === 0) throw new Refused("wrong_target", { message: "There are no words to style there. Code has no styles: quote other words, or name blocks of text." });
  return restyledIn(ranges, op);
};

import { Parser } from "htmlparser2";

/** An element of some HTML that has an id, and where in it that stands. */
export interface NamedSlot {
  name: string;
  classes: string | undefined;
  style: string | undefined;
  /** From its first letter to after its last. */
  start: number;
  end: number;
  /** The same of what is in it. */
  innerStart: number;
  innerEnd: number;
  /** How many others with an id it is in. */
  depth: number;
}

/** The elements that have an id, but for the section around them, in the order they end. The HTML closes every tag. */
export const slotsIn = (html: string): NamedSlot[] => {
  const slots: NamedSlot[] = [];
  const open: (NamedSlot | undefined)[] = [];
  const parser: Parser = new Parser(
    {
      onopentag: (tag, { id, class: classes, style }) => {
        const depth = open.filter((one) => one !== undefined).length;
        const innerStart = parser.endIndex + 1;
        open.push(id === undefined || tag === "section" ? undefined : { name: id, classes, style, depth, start: parser.startIndex, innerStart, innerEnd: innerStart, end: innerStart });
      },
      onclosetag: (...[, isImplied]) => {
        const slot = open.pop();
        if (slot === undefined) return;
        slots.push(isImplied ? slot : { ...slot, innerEnd: parser.startIndex, end: parser.endIndex + 1 });
      },
    },
    { recognizeSelfClosing: true },
  );
  parser.end(html);
  return slots;
};

/** A tag with its attributes. */
export interface LoneTag {
  tag: string;
  attributes: Record<string, string>;
}

/** The element that is all of some HTML. None when there are several, or words beside it. */
export const onlyIn = (html: string): LoneTag | undefined => {
  const found: (LoneTag | undefined)[] = [];
  let depth = 0;
  const parser: Parser = new Parser(
    {
      onopentag: (tag, attributes) => {
        if (depth === 0) found.push({ tag, attributes });
        depth += 1;
      },
      onclosetag: () => {
        depth -= 1;
      },
      ontext: (text) => {
        if (depth === 0 && text.trim() !== "") found.push(undefined);
      },
    },
    { recognizeSelfClosing: true },
  );
  parser.end(html);
  return found.length === 1 ? found[0] : undefined;
};

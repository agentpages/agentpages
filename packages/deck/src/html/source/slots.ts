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

/** Some letters of a text. */
export interface Stretch {
  start: number;
  end: number;
}

interface Open extends Stretch {
  isLeft: boolean;
  /** Whether something in it stays, and whether something went. */
  stays: boolean;
  went: boolean;
}

/** Where the elements with some ids are in HTML, each with the boxes around it that hold nothing without them. */
export const emptiedBy = (html: string, left: ReadonlySet<string>): Stretch[] => {
  const open: Open[] = [{ start: 0, end: 0, isLeft: false, stays: true, went: false }];
  const gone: Stretch[] = [];
  const parser: Parser = new Parser(
    {
      onopentag: (tag, { id = "" }) => {
        open.push({ start: parser.startIndex, end: 0, isLeft: left.has(id), stays: tag === "section", went: false });
      },
      ontext: (text) => {
        for (const one of open.slice(-1)) one.stays ||= text.trim() !== "";
      },
      onclosetag: () => {
        const [around, one] = open.splice(-2);
        if (around === undefined || one === undefined) return;
        const isGone = one.isLeft || (one.went && !one.stays);
        if (isGone) gone.push({ start: one.start, end: parser.endIndex + 1 });
        open.push({ ...around, stays: around.stays || !isGone, went: around.went || isGone });
      },
    },
    { recognizeSelfClosing: true },
  );
  parser.end(html);
  return gone.filter((one) => !gone.some((other) => other !== one && other.start <= one.start && other.end >= one.end));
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

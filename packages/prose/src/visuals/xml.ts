/** An element of XML, and where it is in the text it was read from. */
export interface XmlElement {
  name: string;
  attrs: [string, string][];
  children: XmlChild[];
  /** Where it starts in the text, from 0. */
  at: number;
}

/** Words between tags, their entities read, and where they are in the text. */
export interface XmlText {
  text: string;
  from: number;
  to: number;
}

export type XmlChild = XmlElement | XmlText;

/** Why some text is not XML, and where. */
export class XmlError extends Error {
  readonly at: number;

  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

const NAME = /[A-Za-z_][\w.:-]*/uy;
const ATTR = /\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/uy;
const SKIPPED = /\s*(?:<\?xml[^?]*\?>|<!--[\s\S]*?-->)?/uy;

const entity = (name: string, at: number): string => {
  const code = /^#x([\da-f]+)$|^#(\d+)$/iu.exec(name);
  if (code !== null) return String.fromCodePoint(code[1] === undefined ? Number(code[2]) : Number.parseInt(code[1], 16));
  const letters = ENTITIES[name];
  if (letters === undefined) throw new XmlError(`&${name}; is no entity of XML: &lt; &gt; &amp; &quot; &apos; or a number.`, at);
  return letters;
};

/** Text with its entities read. */
export const unescaped = (text: string, from: number): string => {
  let letters = "";
  let last = 0;
  for (const found of text.matchAll(/&([^;&\s<]*)(;?)/gu)) {
    if (found[2] === "") throw new XmlError("Write & as &amp;.", from + found.index);
    letters += text.slice(last, found.index) + entity(String(found[1]), from + found.index);
    last = found.index + found[0].length;
  }
  return letters + text.slice(last);
};

/** Text as it is written between tags or in quotes. */
export const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

interface Reader {
  readonly text: string;
  at: number;
}

const match = (reader: Reader, pattern: RegExp): RegExpExecArray | null => {
  pattern.lastIndex = reader.at;
  const found = pattern.exec(reader.text);
  if (found !== null) reader.at = pattern.lastIndex;
  return found;
};

const fail = (reader: Reader, message: string): never => {
  throw new XmlError(message, reader.at);
};

const attrsOf = (reader: Reader): [string, string][] => {
  const attrs: [string, string][] = [];
  for (let found = match(reader, ATTR); found !== null; found = match(reader, ATTR)) {
    const [, name = "", double, single] = found;
    if (attrs.some(([other]) => other === name)) fail(reader, `${name} is given twice.`);
    attrs.push([name, unescaped(double ?? single ?? "", reader.at)]);
  }
  return attrs;
};

const textOf = (reader: Reader): XmlText | undefined => {
  const from = reader.at;
  const end = reader.text.indexOf("<", from);
  reader.at = end === -1 ? reader.text.length : end;
  return reader.at === from ? undefined : { text: unescaped(reader.text.slice(from, reader.at), from), from, to: reader.at };
};

const childrenOf = (reader: Reader, name: string): XmlChild[] => {
  const children: XmlChild[] = [];
  for (;;) {
    match(reader, /(?:<!--[\s\S]*?-->)*/uy);
    if (match(reader, new RegExp(String.raw`</${name.replaceAll(".", String.raw`\.`)}\s*>`, "uy")) !== null) return children;
    if (reader.at >= reader.text.length) fail(reader, `<${name}> is never closed.`);
    const child = reader.text.startsWith("<", reader.at) ? elementOf(reader) : textOf(reader);
    if (child !== undefined) children.push(child);
  }
};

function elementOf(reader: Reader): XmlElement {
  const at = reader.at;
  if (match(reader, /</uy) === null) fail(reader, "A tag should start here.");
  const name = match(reader, NAME)?.[0] ?? fail(reader, `Only elements are allowed here, such as <g>: no ${reader.text.slice(reader.at, reader.at + 9)}.`);
  const attrs = attrsOf(reader);
  const end = match(reader, /\s*(\/?)>/uy) ?? fail(reader, `<${name}> has a broken attribute: write name="value".`);
  return { name, attrs, children: end[1] === "/" ? [] : childrenOf(reader, name), at };
}

/** Reads one element of XML with what it holds. Throws an `XmlError`. */
export const xmlOf = (text: string): XmlElement => {
  const reader: Reader = { text, at: 0 };
  match(reader, SKIPPED);
  const root = elementOf(reader);
  match(reader, /(?:\s|<!--[\s\S]*?-->)*/uy);
  if (reader.at < text.length) fail(reader, "Nothing may follow the outer element.");
  return root;
};

/** The line and column of a place in a text, from 1. */
export const lineAt = (text: string, at: number): string => {
  const before = text.slice(0, at).split("\n");
  return `line ${String(before.length)}, column ${String((before.at(-1) ?? "").length + 1)}`;
};

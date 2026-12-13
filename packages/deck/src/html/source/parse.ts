import { Parser } from "htmlparser2";
import { TooMuch } from "../faults/too-much.js";
import { Lines } from "./lines.js";
import { type Attribute, isTag, type TagNode, type TextNode } from "./nodes.js";

const MOST_LETTERS = 200_000;
const MOST_TAGS = 2_000;
const MOST_DEPTH = 24;

const MOST_TEXT = `${String(MOST_LETTERS)} letters`;

const pageNode = (tag: "html" | "body", parent?: TagNode): TagNode => ({
  tag,
  attributes: new Map(),
  classes: [],
  children: [],
  parent,
  position: 1,
  place: { line: 1, column: 1 },
});

/** The page around the slides. */
const bodyNode = (): TagNode => {
  const page = pageNode("html");
  const body = pageNode("body", page);
  page.children.push(body);
  return body;
};

const PAGE_TAGS = new Set(["html", "head", "body"]);

const classesOf = (value = ""): string[] => [...new Set(value.split(/\s+/u).filter((name) => name !== ""))];

/** Where a value starts, from where its attribute does. */
const valueOffset = (html: string, from: number): number => {
  const before = /^[^\s=>]*\s*=\s*["']?/u.exec(html.slice(from, from + 200))?.[0];
  return from + (before ?? "").length;
};

/** Takes what the parser finds, as a tree. */
class Tree {
  readonly body: TagNode = bodyNode();
  readonly #html: string;
  readonly #lines: Lines;
  #open: TagNode = this.body;
  #attributes = new Map<string, Attribute>();
  #depth = 0;
  #tags = 0;
  #inDrawing = 0;

  constructor(html: string) {
    this.#html = html;
    this.#lines = new Lines(html);
  }

  attribute({ name, value }: { name: string; value: string }, at: number): void {
    const key = this.#inDrawing > 0 ? name : name.toLowerCase();
    if (this.#attributes.has(key)) return;
    this.#attributes.set(key, { value, place: this.#lines.at(at), valuePlace: this.#lines.at(valueOffset(this.#html, at)) });
  }

  opening(tag: string): void {
    this.#attributes = new Map();
    if (tag === "svg") this.#inDrawing += 1;
  }

  open(tag: string, at: number): void {
    if (PAGE_TAGS.has(tag)) this.#openPage(tag);
    else this.#openTag(tag, at);
    if (this.#isEmpty(tag)) this.#shut();
  }

  /** A `<line>` of a slide holds nothing, whether or not it is closed. One of a drawing is as HTML has it. */
  #isEmpty(tag: string): boolean {
    return tag === "line" && this.#inDrawing === 0;
  }

  #shut(): void {
    this.#depth -= 1;
    this.#open = this.#open.parent ?? this.body;
  }

  /** Those of a whole page are there already: they only bring what they say of it. */
  #openPage(tag: string): void {
    const node = tag === "html" ? this.body.parent : this.body;
    if (node === undefined || tag === "head") return;
    node.attributes = this.#attributes;
    node.classes = classesOf(this.#attributes.get("class")?.value);
  }

  #openTag(tag: string, at: number): void {
    const place = this.#lines.at(at);
    this.#depth += 1;
    this.#tags += 1;
    if (this.#depth > MOST_DEPTH) throw new TooMuch(`Elements are in each other more than ${String(MOST_DEPTH)} deep. Take away groups that do nothing`, place);
    if (this.#tags > MOST_TAGS) throw new TooMuch(`There are more than ${String(MOST_TAGS)} elements. Send fewer slides at once`, place);
    const parent = this.#open;
    const position = (parent.children.findLast(isTag)?.position ?? 0) + 1;
    this.#open = { tag, attributes: this.#attributes, classes: classesOf(this.#attributes.get("class")?.value), children: [], parent, position, place };
    parent.children.push(this.#open);
  }

  /** Says of what was just opened that nobody wrote it. */
  imply(): void {
    this.#open.isImplied = true;
  }

  text(written: string, at: number): void {
    const isFirst = this.#open.tag === "pre" && this.#open.children.length === 0;
    const text = isFirst ? written.replace(/^\r?\n/u, "") : written;
    const last = this.#open.children.at(-1);
    if (last !== undefined && !isTag(last)) last.text += text;
    else this.#open.children.push({ text, place: this.#lines.at(at) } satisfies TextNode);
  }

  close(tag: string): void {
    if (PAGE_TAGS.has(tag)) return;
    if (this.#isEmpty(tag)) return;
    if (tag === "svg") this.#inDrawing -= 1;
    this.#shut();
  }
}

/** Reads HTML as a browser would, and a tag that ends in `/>` as one that holds nothing. What is returned is the body. Throws `TooMuch`. */
export const treeOf = (html: string): TagNode => {
  if (html.length > MOST_LETTERS) throw new TooMuch(`This is longer than ${MOST_TEXT}. Send fewer slides at once`);
  const tree = new Tree(html);
  const parser: Parser = new Parser(
    {
      onopentagname: (tag) => {
        tree.opening(tag);
      },
      onattribute: (name, value) => {
        tree.attribute({ name, value }, parser.startIndex);
      },
      onopentag: (...[tag, , isImplied]) => {
        tree.open(tag, parser.startIndex);
        if (isImplied && tag === "p") tree.imply();
      },
      ontext: (text) => {
        tree.text(text, parser.startIndex);
      },
      onclosetag: (tag) => {
        tree.close(tag);
      },
    },
    { recognizeSelfClosing: true, lowerCaseAttributeNames: false },
  );
  parser.end(html);
  return tree.body;
};

/** What is in the `<style>` tags of an element, in their order. */
export const sheetsIn = (node: TagNode): TextNode[] =>
  node.children.flatMap((child) => {
    if (isTag(child)) return sheetsIn(child);
    return node.tag === "style" ? [child] : [];
  });

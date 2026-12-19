import { Parser } from "htmlparser2";
import { TooMuch } from "../faults/too-much.js";
import { Lines } from "./lines.js";
import { type Attribute, classesIn, isTag, type TagNode, type TextNode } from "./nodes.js";

const MOST_LETTERS = 200_000;
const MOST_TAGS = 2_000;
const MOST_DEPTH = 24;

const MOST_TEXT = `${String(MOST_LETTERS)} letters`;

const PAGE_TAGS = new Set(["html", "head", "body"]);

/** Where a value starts, from where its attribute does. */
const valueOffset = (html: string, from: number): number => {
  const written = html.slice(from, from + 200);
  return from + written.length - written.replace(/[^\s=>]*\s*=\s*["']?/u, "").length;
};

/** Takes what the parser finds, as a tree. */
class Tree {
  readonly #page: TagNode;
  readonly body: TagNode;
  readonly #html: string;
  readonly #lines: Lines;
  #open: TagNode;
  #attributes = new Map<string, Attribute>();
  #depth = 0;
  #tags = 0;
  #inDrawing = 0;

  constructor(html: string) {
    this.#html = html;
    this.#lines = new Lines(html);
    this.#page = this.#pageNode("html");
    this.body = { ...this.#pageNode("body", this.#page), position: 2 };
    this.#page.children.push(this.#pageNode("head", this.#page), this.body);
    this.#open = this.body;
  }

  #pageNode(tag: "html" | "head" | "body", parent?: TagNode): TagNode {
    return { tag, attributes: new Map(), classes: classesIn(), children: [], parent, position: 1, place: this.#lines.at(0) };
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
    if (tag === "html") this.#say(this.#page);
    else if (tag === "body") this.#say(this.body);
    else if (tag !== "head") this.#openTag(tag, at);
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
  #say(node: TagNode): void {
    node.attributes = this.#attributes;
    node.classes = classesIn(this.#attributes.get("class")?.value);
  }

  #openTag(tag: string, at: number): void {
    const place = this.#lines.at(at);
    this.#depth += 1;
    this.#tags += 1;
    if (this.#depth > MOST_DEPTH) throw new TooMuch(`Elements are in each other more than ${String(MOST_DEPTH)} deep. Take away groups that do nothing`, place);
    if (this.#tags > MOST_TAGS) throw new TooMuch(`There are more than ${String(MOST_TAGS)} elements. Send fewer slides at once`, place);
    const parent = this.#open;
    const position = (parent.children.findLast(isTag)?.position ?? 0) + 1;
    this.#open = { tag, attributes: this.#attributes, classes: classesIn(this.#attributes.get("class")?.value), children: [], parent, position, place };
    parent.children.push(this.#open);
  }

  text(written: string, at: number): void {
    const isFirst = this.#open.tag === "pre" && this.#open.children.length === 0;
    const text = isFirst ? written.replace(/^\r?\n/u, "") : written;
    this.#open.children.push({ text, place: this.#lines.at(at) });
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
      onopentag: (tag) => {
        tree.open(tag, parser.startIndex);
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

import type { Attrs, Mark, Node } from "prosemirror-model";
import * as Y from "yjs";
import { type BlockName, type MarkName, schema, type TablePart } from "../model/schema.js";

/** What Yjs holds that is no part of a document. */
export class Unreadable extends Error {}

/** Some letters of a Yjs text, and the marks on them. */
interface Span {
  insert: unknown;
  attributes?: Record<string, Attrs>;
}

const isMark = (name: string): name is MarkName => Object.hasOwn(schema.marks, name);

const isNode = (name: string): name is BlockName | TablePart => Object.hasOwn(schema.nodes, name) && name !== "doc" && name !== "text";

const unreadable = (what: string): Unreadable => new Unreadable(`A document has no ${what}.`);

const markIn = ([name, attrs]: [string, Attrs]): Mark => {
  if (!isMark(name)) throw unreadable(`mark ${name}`);
  return schema.mark(name, attrs);
};

const lettersIn = ({ insert, attributes = {} }: Span): Node => {
  if (typeof insert !== "string") throw unreadable("object in a text");
  return schema.text(insert, Object.entries(attributes).map(markIn));
};

/** A Yjs text, whose delta Yjs leaves without a type. */
interface Spans {
  toDelta(): Span[];
}

const nodesIn = (text: Spans): Node[] => text.toDelta().map(lettersIn);

const asText = (found: Y.XmlElement | Y.XmlText | Y.XmlHook): Y.XmlText => {
  if (found instanceof Y.XmlText) return found;
  throw unreadable("block in a block");
};

/** The texts of a block: one, but for people who wrote into an empty block at once. */
export const textsIn = (element: Y.XmlElement): Y.XmlText[] => element.toArray().map(asText);

const asElement = (found: Y.XmlElement | Y.XmlText | Y.XmlHook): Y.XmlElement => {
  if (found instanceof Y.XmlElement) return found;
  throw unreadable("text outside a block");
};

/** The elements in an element, or in the fragment of a document. */
export const elementsIn = (parent: Y.XmlFragment): Y.XmlElement[] => parent.toArray().map(asElement);

/** The block, row or cell that an element is, with what it holds. It changes nothing. */
export const blockIn = (element: Y.XmlElement): Node => {
  const name = element.nodeName;
  if (!isNode(name)) throw unreadable(`block ${name}`);
  const type = schema.nodes[name];
  const attrs = element.getAttributes();
  const stray = Object.keys(attrs).find((key) => !Object.hasOwn(type.spec.attrs ?? {}, key));
  if (stray !== undefined) throw unreadable(`attribute ${stray} on a ${name}`);
  return type.create(attrs, type.isTextblock ? textsIn(element).flatMap(nodesIn) : elementsIn(element).map(blockIn));
};

/** The attributes of Yjs that are the marks on some letters. */
export const attributesOf = (marks: readonly Mark[]): Record<string, Attrs> => Object.fromEntries(marks.map(({ type, attrs }) => [type.name, attrs]));

type Value = string | number | boolean;

/** What has attributes of any value, where Yjs takes them all for texts. */
interface Attributed {
  setAttribute(name: string, value: Value): void;
  removeAttribute(name: string): void;
}

/** Sets an attribute, or removes it when it is null. */
const setAttribute = (element: Attributed, [name, value]: [string, Value | null]): void => {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
};

/** The attributes of a block, or of a document. The schema has none of another type. */
const valuesOf = ({ attrs }: Node): Record<string, Value | null> => attrs;

/** Sets the attributes that differ between two nodes. Where letters came from is the Store's to say, never an agent's. */
export const setChanged = (element: Attributed, [was, now]: [Node, Node]): void => {
  const before = valuesOf(was);
  const changed = Object.entries(valuesOf(now)).filter(([name, value]) => name !== "split" && value !== before[name]);
  for (const attribute of changed) setAttribute(element, attribute);
};

const textOf = (node: Node): Y.XmlText => {
  const text = new Y.XmlText();
  text.applyDelta(node.children.map(({ text: insert, marks }) => ({ insert, attributes: attributesOf(marks) })));
  return text;
};

/** A node as the editor's binding lays one out, but that a block of text always has its text. */
export const elementOf = (node: Node): Y.XmlElement => {
  const element = new Y.XmlElement(node.type.name);
  const values = Object.entries(valuesOf(node)).filter(([, value]) => value !== null);
  for (const attribute of values) setAttribute(element, attribute);
  element.insert(0, node.isTextblock ? [textOf(node)] : node.children.map(elementOf));
  return element;
};

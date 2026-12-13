import type { Place } from "../faults/faults.js";

export interface Attribute {
  value: string;
  place: Place;
  /** Where the value starts, after its quote. */
  valuePlace: Place;
}

/** Words between tags. */
export interface TextNode {
  text: string;
  place: Place;
}

/** An element as it was written. */
export interface TagNode {
  tag: string;
  attributes: Map<string, Attribute>;
  classes: string[];
  children: SourceNode[];
  parent: TagNode | undefined;
  /** Where it stands among the elements of its parent, from 1. */
  position: number;
  /** Whether nobody wrote it: a browser makes an empty paragraph of a `</p>` that closes nothing. */
  isImplied?: true;
  place: Place;
}

export type SourceNode = TextNode | TagNode;

export const isTag = (node: SourceNode): node is TagNode => "tag" in node;

/** The elements in an element. */
export const tagsIn = ({ children }: TagNode): TagNode[] => children.filter(isTag);

/** The names in the text of a `class`. */
export const classesIn = (text?: string): string[] => [...new Set(text?.match(/\S+/gu))];

export const attributeOf = (node: TagNode, name: string): string | undefined => node.attributes.get(name)?.value;

/** A tag as a message names it, with the id or the class that tells it from others. */
export const tagText = (node: TagNode): string => {
  const named = ["id", "class"].flatMap((name) => {
    const value = attributeOf(node, name);
    return value === undefined ? [] : [` ${name}="${value}"`];
  });
  return `<${node.tag}${named[0] ?? ""}>`;
};

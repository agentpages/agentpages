import type { Node } from "prosemirror-model";

/** The places between the letters of every text of a document, or of those that something holds. */
export const placesIn = (doc: Node, isAsked: (parent: Node | null) => boolean = () => true): number[] => {
  const places: number[] = [];
  doc.descendants((...[node, pos, parent]) => {
    if (node.isTextblock && isAsked(parent)) places.push(...Array.from({ length: node.content.size + 1 }, (_, at) => pos + 1 + at));
    return !node.isTextblock;
  });
  return places;
};

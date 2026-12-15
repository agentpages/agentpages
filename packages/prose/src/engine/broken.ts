import * as Y from "yjs";
import { isTextMarker } from "../model/flat.js";
import type { MergeEffect } from "./touched.js";

/** Whether letters are ended by no marker of a block of text. */
const isHomeless = (item: Y.Item): boolean => {
  let { right } = item;
  while (right !== null && (right.deleted || !right.countable)) ({ right } = right);
  return right === null || (right.content instanceof Y.ContentType && !isTextMarker(right.content.type));
};

/** Whether the content of an item is letters or an atom, and no marker. */
const isOfWords = (content: Y.Item["content"]): boolean => content instanceof Y.ContentString || content instanceof Y.ContentEmbed;

/** What a merge leaves to mend. */
export interface Broken {
  /** Whether it touched a marker, or brought letters that no marker ends. */
  blocks: boolean;
  isNew: MergeEffect["isNew"];
}

export const brokenBy = (_yjs: Y.Doc, { brought, removed, markers, isNew }: MergeEffect): Broken => {
  const live = brought.filter(({ deleted }) => !deleted);
  return {
    isNew,
    blocks: markers.size > 0 || removed.some(({ content }) => content instanceof Y.ContentType) || live.some((item) => isOfWords(item.content) && isHomeless(item)),
  };
};

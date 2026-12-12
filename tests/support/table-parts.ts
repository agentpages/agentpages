import { proseModel, TEXT } from "@agentpages/prose";
import type * as Y from "yjs";
import { docFrom, kept, markerOf } from "./prose-live.ts";

/** Letters, and the fields of markers. */
export type Parts = readonly (Record<string, unknown> | string)[];

/** Puts letters and markers at the end of a text. */
export const partsPut = (text: Y.Text, parts: Parts): void => {
  for (const part of parts) {
    if (typeof part === "string") text.insert(text.length, part);
    else text.insertEmbed(text.length, markerOf(part));
  }
};

export const [TABLE, END] = [{ type: "table", id: "t1" }, { type: "end" }];

export const rowPart = (id: string): Record<string, unknown> => ({ type: "row", id });

export const cell = (column: string): Record<string, unknown> => ({ type: "cell", column });

export const bullet = (id: string): Record<string, unknown> => ({ type: "textblock", id, kind: "bullet" });

/** A text of some letters and markers. */
export const textOf = (parts: Parts): Y.Text => {
  const text = docFrom(proseModel.state(kept())).getText(TEXT);
  partsPut(text, parts);
  return text;
};

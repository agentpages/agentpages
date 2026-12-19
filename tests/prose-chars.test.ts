import { blocksIn, type Commented, coversIn, hasMarker, lettersOn, proseModel, runsIn, schema, TEXT } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { NAMES } from "./support/prose.ts";
import { docFrom, doneBy, type Kept, MAX_UPDATE_BYTES, mergedInto, refusalOf, save, worked, writtenAs } from "./support/prose-live.ts";
import { ANN } from "./support/suggested.ts";

const shapeOf = (document: Kept): { text: Y.Text; doc: Node } => {
  const text = docFrom(proseModel.state(document)).getText(TEXT);
  return { text, doc: schema.node("doc", null, blocksIn(text)) };
};

/** What a person may comment on: from each letter to the next and to the end of its block, and whatever has a marker. */
const choicesIn = (doc: Node): Commented[] => {
  const all: Commented[] = [];
  doc.descendants((node, pos) => {
    const end = pos + node.nodeSize - 1;
    if (node.isTextblock) for (let from = pos + 1; from < end; from += 1) all.push({ from, to: from + 1 }, { from, to: end });
    if (!node.isInline && hasMarker(node)) all.push({ pos });
  });
  return all.filter((on) => !("from" in on) || doc.textBetween(on.from, on.to).trim() !== "");
};

/** The places that carry a thread: each letter by its position, and whatever has a marker by its own. */
const carrying = (doc: Node, thread: string): number[] => {
  const at: number[] = [];
  doc.descendants((node, pos) => {
    if (coversIn(node).some(({ fields }) => fields.thread === thread)) at.push(...Array.from({ length: node.isText ? node.nodeSize : 1 }, (_, offset) => pos + offset));
  });
  return at;
};

const placesOf = (on: Commented): number[] => ("pos" in on ? [on.pos] : Array.from({ length: on.to - on.from }, (_, offset) => on.from + offset));

const byLetters = (document: Kept, [thread, chars]: [string, string[]]): ReturnType<typeof proseModel.edit> =>
  proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { thread, anchor: { chars }, names: NAMES } });

const SHAPES = "one **two** :date[2026-09-29] x\n\n- item a\n  - nested b\n\n| h1 | h2 |\n|---|---|\n| c1 | c2 |\n\n---\n\nlast";

test("[PROSE-40] a comment by the ids of a first and a last letter, or twice by those of a marker, is on what a browser named", () => {
  const document = writtenAs(SHAPES);
  const { text, doc } = shapeOf(document);
  const choices = choicesIn(doc);
  for (const [at, on] of choices.entries()) save(document, worked(byLetters(document, [`t${String(at)}`, lettersOn(text, { doc, on })])).change);
  const after = shapeOf(document).doc;

  expect(choices.map((_, at) => carrying(after, `t${String(at)}`))).toStrictEqual(choices.map(placesOf));
});

test("[PROSE-40] letters in the wrong order, of two blocks or cells, a marker with a letter, and two markers are refused, and a gone letter is named", () => {
  const document = writtenAs(SHAPES);
  const { text, doc } = shapeOf(document);
  const named = (on: Commented): string => lettersOn(text, { doc, on })[0];
  const [one, two, cell, other, item, divider] = [named({ from: 1, to: 2 }), named({ from: 5, to: 6 }), named({ from: 35, to: 36 }), named({ from: 41, to: 42 }), named({ pos: 13 }), named({ pos: 61 })];
  const tried = [[two, one], [one, cell], [cell, other], [item, one], [one, item], [item, divider]].map((chars) => refusalOf(byLetters(document, ["t", chars])));
  mergedInto(document, doneBy(document, (yjs) => { yjs.delete(0, 3); }));

  expect(tried).toStrictEqual(Array.from(tried, () => ({ error: "InvalidParams", code: "not_inline", message: expect.stringContaining("one block") as unknown })));
  expect(refusalOf(byLetters(document, ["t", [one, one]]))).toMatchObject({ code: "char_gone", message: expect.stringContaining(one) as unknown });
});

/** How a browser names the marker that ends a table before the last block: by its id. */
const endOf = (text: Y.Text): string => {
  const { client, clock } = Y.createRelativePositionFromTypeIndex(text, (runsIn(text).at(-1)?.start ?? 0) - 1).item ?? Y.createID(0, 0);
  return `${client.toString(36)}.${String(clock)}`;
};

test("[PROSE-40] a comment twice by the marker that ends a table is on the table", () => {
  const document = writtenAs("| h1 | h2 |\n|---|---|\n| c1 | c2 |\n\nlast");
  const end = endOf(shapeOf(document).text);
  save(document, worked(byLetters(document, ["t1", [end, end]])).change);

  expect(carrying(shapeOf(document).doc, "t1")).toStrictEqual([0]);
});

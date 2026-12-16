import { parseMarkdown, printMarkdown, schema } from "@agentpages/prose";
import { expect, test } from "vitest";
import { done, idsIn, refused, written } from "./support/prose.ts";

test("[DOC-45] [DOC-53] [PROSE-50] setting picture attributes updates alt, clamps width, preserves width, resets left align, and reports exact refusals", () => {
  const doc = written("![A dot](file:dot-png)\n\nAfter");
  const [picId = "", textId = ""] = idsIn(doc);

  const clampedLow = done(doc, { op: "set", target: { blocks: [picId] }, width: 10 }).doc;
  const clampedHigh = done(doc, { op: "set", target: { blocks: [picId] }, width: 5000 }).doc;
  const sized = done(doc, { op: "set", target: { blocks: [picId] }, width: 480, align: "center" }).doc;
  const renamed = done(sized, { op: "set", target: { blocks: [picId] }, alt: "Renamed" }).doc;
  const leftAligned = done(renamed, { op: "set", target: { blocks: [picId] }, align: "left" }).doc;

  expect(clampedLow.child(0).attrs.width).toBe(40);
  expect(clampedHigh.child(0).attrs.width).toBe(1200);
  expect(renamed.child(0).attrs).toMatchObject({ alt: "Renamed", width: 480, align: "center" });
  expect(leftAligned.child(0).attrs.align).toBeNull();
  expect(refused(doc, { op: "set", target: { blocks: [picId] }, width: "wide" })).toMatchObject({
    code: "wrong_target",
    message: 'ops[0]: The `width` of a picture is a number of pixels from 40 to 1200, not "wide".',
  });
  expect(refused(doc, { op: "set", target: { blocks: [picId] }, level: 2 })).toMatchObject({
    code: "wrong_target",
    message: "ops[0]: A picture has no `level`. It has alt, caption, width and align.",
  });
  expect(refused(doc, { op: "set", target: { blocks: [picId, textId] }, align: "center" })).toMatchObject({
    code: "wrong_target",
    message: `ops[0]: Block ${picId} is a picture, not text.`,
  });
});

test("[DOC-45] [PROSE-50] printing pictures omits empty captions and escapes delimiters in alt and caption", () => {
  const plain = schema.nodes.picture.create({ file: "dot-png", alt: "A dot", caption: "" });
  const special = schema.nodes.picture.create({ file: "dot-png", alt: String.raw`A [b] \ c`, caption: String.raw`Say "hi" \ bye` });
  const printed = printMarkdown([special]);
  const [roundTripped] = parseMarkdown(printed).blocks;

  expect(printMarkdown([plain])).toBe("![A dot](file:dot-png)");
  expect(printed).toBe(String.raw`![A \[b\] \\ c](file:dot-png "Say \"hi\" \\ bye")`);
  expect(roundTripped?.attrs).toMatchObject({ alt: String.raw`A [b] \ c`, caption: String.raw`Say "hi" \ bye` });
});

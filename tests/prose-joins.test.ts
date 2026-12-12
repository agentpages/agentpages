import { blocksIn, proseModel, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { docFrom, writtenAs } from "./support/prose-live.ts";

test("[PROSE-13] [PROSE-19] words that no marker ends yet stay where another person types in them, when they are joined to the block before", () => {
  const yjs = docFrom(proseModel.state(writtenAs("one\n\ntwo")));
  const text = yjs.getText(TEXT);
  text.delete(text.length - 1, 1);
  const other = docFrom(Y.encodeStateAsUpdate(yjs));
  other.getText(TEXT).insert("one".length + 2, "X");

  const doc = schema.node("doc", null, blocksIn(text));
  stepsWritten(text, [[new Transform(doc).join(doc.child(0).nodeSize)], { most: Infinity }]);
  Y.applyUpdate(yjs, Y.encodeStateAsUpdate(other));

  expect(blocksIn(text).map(({ textContent }) => textContent)).toStrictEqual(["onetXwo"]);
});

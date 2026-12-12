import { expect, test } from "vitest";
import * as Y from "yjs";
import { editing, others, page, savedIn, type } from "../support/doc-editor.ts";

test.each([[1], [2 ** 32 - 1]])("[PROSE-19] what a person types at the end of the last block stays in it while another adds a block after it, from client %i", async (client) => {
  const editor = editing(["a", "b|"]);
  await type(editor, " c");
  editor.stored.clientID = client;
  others(editor, (body) => {
    body.insert(body.length, "new");
    body.insertEmbed(body.length, new Y.Map([["type", "textblock"], ["id", "n1"]]));
  });

  expect(page(editor)).toStrictEqual(["a", "b c|", "new"]);
  expect(savedIn(editor)).toBe("a\nb c\nnew");
});

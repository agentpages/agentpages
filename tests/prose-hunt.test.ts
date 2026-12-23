import { anyDoc, anyMarkdown, counting, idsIn, isBox, NAMES, AGENT } from "./support/prose.ts";
import { opOf } from "./support/prose-plan.ts";
import { expect, test } from "vitest";
import type { Node } from "prosemirror-model";
import * as fc from "fast-check";
import { edit, parseMarkdown, printMarkdown, schema } from "@agentpages/prose";
import type { DocContent, DocOp, DocTarget } from "@agentpages/protocol";

const again = (markdown: string): string => printMarkdown(parseMarkdown(markdown).blocks);

const lettersIn = (text: string): string => text.replaceAll(/[\s\\]+/gu, "");

test("[PROSE-16] any document, as Markdown, comes back as the same Markdown", () => {
  fc.assert(
    fc.property(anyDoc, (doc) => {
      const markdown = printMarkdown(doc.children);

      expect(again(markdown)).toBe(markdown);
    }),
    { numRuns: 400, seed: 1 },
  );
});

test("[PROSE-16] any document keeps its text as Markdown", () => {
  fc.assert(
    fc.property(anyDoc, (doc) => {
      const back = parseMarkdown(printMarkdown(doc.children)).blocks;

      expect(lettersIn(back.map(({ textContent }) => textContent).join(""))).toBe(lettersIn(doc.textContent));
    }),
    { numRuns: 400, seed: 1 },
  );
});

test("[PROSE-16] any text is Markdown, and after one reading it is the same for good", () => {
  fc.assert(
    fc.property(anyMarkdown, (markdown) => {
      const { blocks } = parseMarkdown(markdown);
      schema.node("doc", null, blocks).check();
      fc.pre(!blocks.some(isBox));
      const printed = printMarkdown(blocks);

      expect(again(printed)).toBe(printed);
    }),
    { numRuns: 400, seed: 1 },
  );
});

const anyContent: fc.Arbitrary<DocContent> = fc.oneof(
  anyMarkdown.map((markdown) => ({ markdown })),
  anyMarkdown.map((text) => ({ text })),
);

const anyEdit = anyDoc.chain((doc) =>
  fc.record({
    doc: fc.constant(doc),
    ops: fc.array(
      fc
        .record({
          target: fc.constantFrom<DocTarget>({ root: true }, ...idsIn(doc).map((id) => ({ blocks: [id] }))),
          content: anyContent,
          kind: fc.constantFrom("before", "after", "start", "end", "replace", "delete"),
        })
        .map(opOf),
      { maxLength: 4 },
    ),
  }),
);

const docAfter = (doc: Node, ops: DocOp[]): Node => {
  const result = edit(doc, { ops, random: counting(), names: NAMES, by: AGENT });
  if ("text" in result) return result.transform.doc;
  if (["overlap", "no_change"].includes(result.refusal.code)) return doc;
  throw new Error(result.refusal.message);
};

test("[PROSE-5] any edit leaves a valid document with an id for every block", () => {
  fc.assert(
    fc.property(anyEdit, ({ doc, ops }) => {
      const after = docAfter(doc, ops);
      after.check();

      expect(new Set(idsIn(after)).size).toBe(after.childCount);
      expect(idsIn(after)).not.toContain("null");
    }),
    { numRuns: 300, seed: 1 },
  );
});

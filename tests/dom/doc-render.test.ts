import { docOf, schema } from "@agentpages/doc";
import { DOMParser, DOMSerializer, type Node } from "prosemirror-model";
import { expect, test } from "vitest";

const rendered = (doc: Node): string => {
  const element = document.createElement("div");
  DOMSerializer.fromSchema(schema).serializeFragment(doc.content, { document }, element);
  return element.innerHTML;
};

const block = (id: string, data: object): { id: string; data: Record<string, unknown> } => ({ id, data: { parent: null, index: id, ...data } });

const MARKED = [{ text: "b", bold: true }, { text: "i", italic: true }, { text: "c", code: true }, { text: "l", link: "https://a.test" }];

test("[VIEW-2] every block is an element that carries its collection and id, and how deep it is", () => {
  const doc = docOf([
    block("a", { kind: "heading", level: 2, content: [{ text: "A <b>" }] }),
    block("b", { kind: "paragraph", content: MARKED }),
    block("c", { kind: "quote", content: [] }),
    block("d", { kind: "list-item", list: "ordered", content: [] }),
    block("e", { kind: "code", text: "x\ny", parent: "d" }),
    block("f", { kind: "divider" }),
  ]);

  expect(rendered(doc)).toBe(
    [
      '<h2 data-agentpages-doc="blocks/a" data-depth="0">A &lt;b&gt;</h2>',
      '<p data-agentpages-doc="blocks/b" data-depth="0"><strong>b</strong><em>i</em><code>c</code><a href="https://a.test" title="https://a.test" target="_blank" rel="noopener noreferrer">l</a></p>',
      '<blockquote data-agentpages-doc="blocks/c" data-depth="0"></blockquote>',
      '<li data-agentpages-doc="blocks/d" data-depth="0" data-list="ordered"></li>',
      '<pre data-agentpages-doc="blocks/e" data-depth="1"><code>x\ny</code></pre>',
      '<hr data-agentpages-doc="blocks/f" data-depth="0">',
    ].join(""),
  );
});

/** How ProseMirror reads what was typed into a block. */
const readBack = (element: Element, topNode: Node): Node =>
  DOMParser.fromSchema(schema).parse(element, { topNode, preserveWhitespace: topNode.type.whitespace === "pre" ? "full" : true });

test.each(Object.values(schema.nodes).filter(({ inlineContent }) => inlineContent))("the editor reads back every space and newline typed into a block", (type) => {
  const element = document.createElement("p");
  element.textContent = " a \n\n b\t";

  expect(readBack(element, type.create()).textContent).toBe(" a \n\n b\t");
});

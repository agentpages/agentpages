import { schema } from "@agentpages/prose";
import { prosemirrorJSONToYXmlFragment } from "@tiptap/y-tiptap";
import * as Y from "yjs";

/** Where the cursor is in what is written. */
export const CURSOR = /\|/gu;

/** The attributes of a block, by how its line begins. */
export const KINDS: [string, Record<string, unknown>][] = [
  ...[6, 5, 4, 3, 2, 1].map((level): [string, Record<string, unknown>] => [`${"#".repeat(level)} `, { kind: "heading", level }]),
  ["- ", { kind: "bullet" }],
  ["1. ", { kind: "ordered" }],
  ["[ ] ", { kind: "check" }],
  ["[x] ", { kind: "check", checked: true }],
  ["> ", { kind: "quote" }],
  ["v ", { kind: "toggle" }],
  ["^ ", { kind: "footnote" }],
  ["[toc]", { kind: "contents" }],
  ["$ ", { kind: "code" }],
  ["---", { kind: "divider" }],
  ["::", { kind: "pending" }],
  ["", { kind: "paragraph" }],
];

/** A block as a test writes it. */
export interface Line {
  depth: number;
  attrs: Record<string, unknown>;
  text: string;
}

export const lineOf = (line: string): Line => {
  const trimmed = line.trimStart();
  const [start, attrs] = KINDS.find(([begin]) => trimmed.startsWith(begin)) ?? ["", {}];
  return { depth: (line.length - trimmed.length) / 2, attrs, text: trimmed.slice(start.length).replaceAll("\\n", "\n").replaceAll("\\t", "\t") };
};

/** A block as another editor has it. */
const blockOf = ({ depth, attrs, text }: Line, at: number): object => {
  const letters = text.replaceAll(CURSOR, "");
  const place = { id: `b${at + 1}`, depth };
  if (attrs.kind === "divider" || attrs.kind === "contents") return { type: attrs.kind, attrs: place };
  if (attrs.kind === "pending") return { type: "pending", attrs: { ...place, intent: text } };
  return { type: "textblock", attrs: { ...place, ...attrs }, content: letters === "" ? [] : [{ type: "text", text: letters }] };
};

/** Writes blocks into a live document, each text with its one `XmlText`. */
export const write = (body: Y.XmlFragment, lines: string[]): void => {
  prosemirrorJSONToYXmlFragment(schema, { type: "doc", content: lines.map(lineOf).map(blockOf) }, body);
  body.toArray().forEach((block) => {
    if (block instanceof Y.XmlElement && block.nodeName === "textblock" && block.length === 0) block.insert(0, [new Y.XmlText()]);
  });
};

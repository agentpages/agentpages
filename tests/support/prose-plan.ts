import { hashOf } from "@agentpages/prose";
import type { DocContent, DocOp, DocSide, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { docFrom, done, shapeOf } from "./prose.ts";

export const plan = (): Node => docFrom(`# Launch plan

We ship on **Friday** if the checks pass.

- Book the room
    - Ask Ana
- [ ] Send invites

## Risks

::pending[Risks: what could slip]

### Small

Tiny

## Last

\`\`\`ts
const a = 1;
\`\`\``);

export const hash = (...at: number[]): string => hashOf(at.map((one) => plan().child(one)));

export const shapes = (doc: Node): string[] => doc.children.map(shapeOf);

/** What an edit of the plan leaves, as Markdown. */
export const left = (...ops: DocOp[]): string[] => shapes(done(plan(), ...ops).doc);

export const before = (): string[] => shapes(plan());

/** The plan with other blocks in the place of some. */
export const planWith = (...[at, gone, ...come]: [number, number, ...string[]]): string[] => before().toSpliced(at, gone, ...come);

export const bare = (text: string): string => text.replaceAll(/^@(\w+) [0-9a-f]{8}(?= |$)/gmu, "@$1");

export const X = { markdown: "x" };

export const insertedAt = (at: DocTarget, content: DocContent) => (side: DocSide): string[] => left({ op: "insert", at, side, content });

export const xAt = (id: string, side: DocSide): string[] => insertedAt({ blocks: [id] }, X)(side);

export const textAt = (id: string, side: DocSide): string[] => insertedAt({ blocks: [id] }, { text: "x" })(side);

export const start = (doc: Node): string[] => shapes(done(doc, { op: "insert", at: { root: true }, side: "end", content: X }).doc);

export const rewordedTo = (find: string, text: string): DocOp => ({ op: "replace", target: { find }, content: { text } });

export const blockTo = (id: string, content: DocContent): DocOp => ({ op: "replace", target: { blocks: [id] }, content, force: true });

export const without = (markdown: string, find: string): string[] => shapes(done(docFrom(markdown), { op: "delete", target: { find } }).doc);

export const deleted = (ifHash: string | string[]): DocOp => ({ op: "delete", target: { blocks: ["a8"] }, ifHash });

export const opOf = ({ target, content, kind }: { target: DocTarget; content: DocContent; kind: DocSide | "replace" | "delete" }): DocOp => {
  if (kind === "replace") return { op: kind, target, content, force: true };
  return kind === "delete" ? { op: kind, target, force: true } : { op: "insert", at: target, side: kind, content };
};

/** An op that words one block anew. */
export const tiny: DocOp = { op: "replace", target: { find: "Tiny" }, content: { text: "Small" } };

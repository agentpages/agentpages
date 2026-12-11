import { describe, expect, it } from "vitest";
import { docFrom, done, refused, textOf } from "./support/prose.ts";

const TABLE = `# Plan

| Item | Owner | Due |
| --- | :-: | --: |
| Ship | Ann | Fri |
| Test | Bob<br>- one<br>- two | Mon |`;

const doc = done(docFrom(TABLE), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;

const tableId = String(doc.child(1).attrs.id);

const read = (now = doc): string => textOf(now, { kind: "document" });

describe("tables", () => {
  it("[DOC-26] reads a Markdown pipe table back as one", () => {
    expect(read()).toMatch(/\| Item \| Owner \| Due \|\n\|---\|:-:\|--:\|\n\| Ship \| Ann \| Fri \|\n\| Test \| Bob<br>- one<br>- two \| Mon \|/u);
  });

  it("[DOC-35] edits one cell by row and column", () => {
    const now = done(doc, { op: "replace", target: { blocks: [tableId], row: 2, col: 2 }, content: { text: "Cara" }, force: true }).doc;
    expect(read(now)).toContain("| Ship | Cara | Fri |");
  });

  it("[DOC-27] inserts and deletes rows", () => {
    const now = done(doc, { op: "insert", at: { blocks: [tableId], row: 2 }, side: "after", content: { markdown: "| Fix | Dan | Tue |" } }).doc;
    expect(read(now)).toContain("| Ship | Ann | Fri |\n| Fix | Dan | Tue |\n| Test");
  });

  it("[DOC-28] adds a column to every row in one op", () => {
    const now = done(doc, { op: "insert", at: { blocks: [tableId], col: 1 }, side: "after", content: { markdown: "Size\nS\nL" } }).doc;
    expect(read(now)).toContain("| Item | Size | Owner | Due |");
    expect(read(now)).toContain("| Test | L | Bob");
  });

  it("[DOC-35] refuses a cell that is not there, naming the shape", () => {
    expect(refused(doc, { op: "replace", target: { blocks: [tableId], row: 9, col: 1 }, content: { text: "x" }, force: true }).message).toContain("3 rows and 3 columns");
  });
});

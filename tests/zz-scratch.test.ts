import { it } from "vitest";
import { docFrom, done, refused, textOf } from "./support/prose.ts";
it("x", () => {
  let doc = done(docFrom("# Plan\n\n| Item | Owner | Due |\n| --- | :-: | --: |\n| Ship | Ann | Fri |\n| Test | Bob<br>- one<br>- two | Mon |"), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;
  const t = String(doc.child(1).attrs.id);
  console.log(textOf(doc, { kind: "outline" }));
  let r = done(doc, { op: "set", target: { table: t, row: 2, col: 1 }, colspan: 2 }, { op: "set", target: { table: t, col: 3 }, width: 120 }, { op: "set", target: { table: t, row: 3 }, color: "green" });
  console.log(r.text, r.notices); doc = r.doc;
  console.log(textOf(doc, { kind: "document" }));
  r = done(doc, { op: "delete", target: { table: t, col: 2 }, force: true }); console.log(textOf(r.doc, { kind: "document" }));
  console.log(textOf(doc, { kind: "search", text: "one" }));
  r = done(doc, { op: "replace", target: { find: "Fri" }, content: { text: "Sat" } }, { op: "format", target: { table: t, row: 1 }, italic: true }); console.log(textOf(r.doc, { kind: "document" }));
  console.log(JSON.stringify(refused(doc, { op: "delete", target: { table: t, row: 2 }, ifHash: "00000000" })));
});

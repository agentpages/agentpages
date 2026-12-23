import { chartOf, chartRows, edit, isVisual, visualErrors, type ChartSpec } from "@agentpages/prose";
import { expect, test } from "vitest";
import { idsIn, written } from "./support/prose.ts";

const SPEC: ChartSpec = { mark: "bar", x: "a", y: ["b"] };

const chartErrors = (source: string): string[] => {
  const read = chartOf(source);
  return "errors" in read ? read.errors : [];
};

test("[DOC-47] [DOC-51] [PROSE-52] chart spec validation checks required fields, unknown fields, JSON parsing, and every field type", () => {
  expect(chartErrors("{bad")).toHaveLength(1);
  expect(chartErrors("{bad")[0]).toMatch(/^The first lines are no JSON object: .+\.$/u);
  expect(chartOf("[1, 2]")).toStrictEqual({ errors: ["The first lines are no JSON object."] });
  expect(chartOf("{}")).toStrictEqual({ errors: ["`mark` is missing.", "`x` is missing.", "`y` is missing."] });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"],"extra":1}\n\na,b\nx,1')).toStrictEqual({
    errors: ["`extra` is no field of a chart: mark, x, y, title, stacked, range, file."],
  });
  expect(chartOf('{"mark":"bar","x":1,"y":"b","title":1,"stacked":"yes","range":"0-10","file":1}')).toStrictEqual({
    errors: [
      "`x` is 1: it is the name of a column.",
      '`y` is "b": it is a list of names of columns.',
      "`title` is 1: it is words.",
      '`stacked` is "yes": it is true or false.',
      '`range` is "0-10": it is [lowest, highest].',
      "`file` is 1: it is the id of a CSV file of the page.",
    ],
  });
  expect(chartOf('{"mark":"bar","x":"a","y":[]}\n\na,b\nx,1')).toStrictEqual({
    errors: ["`y` is []: it is a list of names of columns."],
  });
  expect(chartOf('{"mark":"bar","x":"a","y":["b",1]}\n\na,b\nx,1')).toStrictEqual({
    errors: ['`y` is ["b",1]: it is a list of names of columns.'],
  });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"],"range":[0,10,20]}\n\na,b\nx,1')).toStrictEqual({
    errors: ["`range` is [0,10,20]: it is [lowest, highest]."],
  });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"],"range":[0,"10"]}\n\na,b\nx,1')).toStrictEqual({
    errors: ['`range` is [0,"10"]: it is [lowest, highest].'],
  });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"],"range":[5,5]}\n\na,b\nx,1')).toStrictEqual({
    errors: ["`range` is [5,5]: it is [lowest, highest]."],
  });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"],"title":"Sales","stacked":true,"range":[0,10]}\n\na,b\nx,5')).toMatchObject({
    ok: { spec: { title: "Sales", stacked: true, range: [0, 10] }, rows: [["x", 5]] },
  });
});

test("[DOC-47] [DOC-51] [PROSE-52] chart rows and source splitting validate CSV errors, columns, numbers, blank lines, and file option", () => {
  expect(chartRows(SPEC, 'a,b\n"unclosed')).toStrictEqual({
    errors: ["Line 2: a quote is not closed, or text follows one."],
  });
  expect(chartRows({ mark: "bar", x: "a", y: ["missing"] }, "a,b\nx,1")).toStrictEqual({
    errors: ["No column is named `missing`. The columns are a, b."],
  });
  expect(chartRows(SPEC, "a,b")).toStrictEqual({ errors: ["There is a header but no row."] });
  expect(chartRows(SPEC, "a,b\nx")).toStrictEqual({ errors: ["Row 1 has 1 values, the header 2."] });
  expect(chartRows(SPEC, "a,b\nx,")).toStrictEqual({ errors: ['Row 1, `b`: "" is no number.'] });
  expect(chartRows(SPEC, 'a,b\nx,"   "')).toStrictEqual({ errors: ['Row 1, `b`: "   " is no number.'] });
  expect(chartRows(SPEC, "a,b\nx,ten")).toStrictEqual({ errors: ['Row 1, `b`: "ten" is no number.'] });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"]}')).toStrictEqual({
    errors: ["No rows: after the spec, an empty line, a header line and a line a row; or `file`, a CSV file of the page."],
  });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"],"file":"f"}')).toStrictEqual({
    ok: { spec: { mark: "bar", x: "a", y: ["b"], file: "f" }, header: [], rows: [] },
  });
  expect(chartOf('{"mark":"bar","x":"a","y":["b"],"file":"f"}\n\na,b\nx,1')).toStrictEqual({
    errors: ["Give rows or `file`, not both."],
  });
  expect(chartOf('\n\n{"mark":"bar","x":"a","y":["b"]}\n\n  "a",b\n\nx,1\n\n')).toStrictEqual({
    ok: { spec: SPEC, header: ["a", "b"], rows: [["x", 1]] },
  });
});

test("[DOC-41] [DOC-42] [DOC-43] [DOC-44] [DOC-51] visual checks cover mermaid, latex, csv, markdown, and isVisual", () => {
  expect(isVisual("chart")).toBe(true);
  expect(isVisual("python")).toBe(false);
  expect(visualErrors("markdown", "# anything")).toStrictEqual([]);
  expect(visualErrors("mermaid", "---\ntitle: Hi\n---\n\n%% note\n  flowchart LR\n  A --> B")).toStrictEqual([]);
  expect(visualErrors("mermaid", "not a flowchart LR")).toStrictEqual([
    'The first line names no kind of diagram, such as `flowchart LR` or `sequenceDiagram`: "not a flowchart LR".',
  ]);
  expect(visualErrors("mermaid", "%% ---\ntitle: Hi\n---\n\nflowchart LR")).toStrictEqual([
    'The first line names no kind of diagram, such as `flowchart LR` or `sequenceDiagram`: "title: Hi".',
  ]);
  expect(visualErrors("mermaid", "%% only comment")).toStrictEqual([
    'The first line names no kind of diagram, such as `flowchart LR` or `sequenceDiagram`: "".',
  ]);
  expect(visualErrors("latex", String.raw`\{}`)).toStrictEqual(["A } at letter 3 closes no {."]);
  expect(visualErrors("latex", "{{")).toStrictEqual(["2 { are never closed."]);
  expect(visualErrors("latex", String.raw`\begin{align}x\end{align}`)).toStrictEqual([]);
  expect(visualErrors("latex", String.raw`\begin{align}x`)).toStrictEqual([String.raw`\begin{align} is never ended.`]);
  expect(visualErrors("latex", String.raw`\begin{align}x\end{matrix}`)).toStrictEqual([
    String.raw`\end{matrix} closes no \begin{matrix}.`,
  ]);
  expect(visualErrors("latex", "$x$")).toStrictEqual([
    "Write the formula without $ around it: the block is one formula, shown on its own line.",
  ]);
  expect(visualErrors("latex", String.raw`\$5`)).toStrictEqual([]);
  expect(visualErrors("csv", '"unclosed')).toStrictEqual(["Line 1: a quote is not closed, or text follows one."]);
  expect(visualErrors("csv", "a,b\n1")).toStrictEqual(["Line 2 has 1 values, the first 2."]);
});

const cycling = (picks: readonly number[]): (() => number) => {
  let step = 0;
  return () => {
    const value = picks[step % picks.length] ?? 0.5;
    step += 1;
    return value;
  };
};

const edited = (doc: ReturnType<typeof written>, options: Parameters<typeof edit>[1]): ReturnType<typeof written> => {
  const result = edit(doc, options);
  return "transform" in result ? result.transform.doc : doc;
};

test("[PROSE-1] [PROSE-2] editing assigns fresh non-colliding ids to inserted blocks and preserves splice positions", () => {
  const doc = written("First\n\nSecond");
  const [firstId = "", secondId = ""] = idsIn(doc);
  const random = cycling([0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.5, 0.75, 0.1, 0.2, 0.3, 0.4, 0.6]);
  const after = edited(doc, {
    ops: [
      { op: "insert", at: { blocks: [firstId] }, side: "after", content: { text: "Middle\n\n- Item one\n- Item two" } },
      { op: "insert", at: { blocks: [secondId] }, side: "after", content: { text: "Last" } },
    ],
    random,
    names: { tabs: [], people: [], enums: [], me: "u1" },
    by: { id: "agent" },
  });
  const allIds = idsIn(after);

  expect(allIds).toContain(firstId);
  expect(allIds).toContain(secondId);
  expect(allIds.length).toBeGreaterThan(4);
  expect(allIds.every((id) => id.length > 0)).toBe(true);
  expect(new Set(allIds).size).toBe(allIds.length);
  expect(after.child(0).textContent).toBe("First");
  expect(after.child(1).textContent).toBe("Middle");
  expect(after.child(after.childCount - 2).textContent).toBe("Second");
  expect(after.child(after.childCount - 1).textContent).toBe("Last");
});

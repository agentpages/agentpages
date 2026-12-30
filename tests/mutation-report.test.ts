import { expect, test } from "vitest";
import { issueBody, mergeReports, stateOf } from "../scripts/mutation/report.ts";

const link = { url: "https://github.com/agentpages/agentpages/actions/runs/42", sha: "abc123", unfinished: false };
const file = "packages/sqlite/src/a.ts";
const other = "packages/host/src/b.ts";
const mutation = { mutatorName: "ArithmeticOperator", replacement: "a - b", location: { start: { line: 17 } } };

const report = (source: string, statuses: string[]): string =>
  JSON.stringify({ files: { [source]: { mutants: statuses.map((status) => ({ ...mutation, status })) } } });

const run = { full: false, unfinished: false, reports: [report(file, ["Survived"]), report(other, ["NoCoverage"])] };
const previous = mergeReports({}, run);

test("each shard contributes survivors, uncovered mutants and errors with source locations", () => {
  const statuses = ["Survived", "NoCoverage", "RuntimeError", "CompileError"];
  const state = mergeReports({}, { ...run, reports: [report(file, [...statuses, "Killed", "Timeout"]), report(other, ["Killed"])] });
  expect(state).toStrictEqual({ [file]: statuses.map((status) => ({ file, status, line: 17, mutatorName: mutation.mutatorName, replacement: mutation.replacement })) });
});

test("an incremental run replaces findings, drops a clean file and retains an untested one", () => {
  const clean = mergeReports(previous, { ...run, reports: [report(file, ["Killed"])] });
  expect(clean).toStrictEqual({ [other]: previous[other] });
  expect(mergeReports(clean, { ...run, reports: [report(other, ["RuntimeError"])] })).toMatchObject({ [other]: [{ status: "RuntimeError" }] });
});

test("only a finished full run clears untested files", () => {
  const full = { ...run, full: true, reports: [JSON.stringify({ config: { mutate: [file] }, files: {} })] };
  expect(mergeReports(previous, full)).toStrictEqual({});
  expect(mergeReports(previous, { ...full, unfinished: true })).toStrictEqual({ [other]: previous[other] });
});

test("the issue links the run and names every file a developer can reproduce", () => {
  const body = issueBody(previous, { ...link, unfinished: true });
  for (const part of [file, other, "pnpm test:mutation <file>", link.url, link.sha, "did not finish", "L17"]) expect(body).toContain(part);
  expect(stateOf(body)).toStrictEqual(previous);
});

test("a replacement cannot end the state comment or hide the state of a truncated issue", () => {
  const tricky = report(file, ["Survived"]).replace("a - b", "--> ` <!--");
  const small = mergeReports({}, { ...run, reports: [tricky] });
  const saved = issueBody(small, link);
  expect(saved.slice(saved.lastIndexOf("<!-- mutation-state:")).match(/-->/gu)).toHaveLength(1);
  expect(stateOf(saved)).toStrictEqual(small);
  const large = mergeReports({}, { ...run, reports: [report(other, Array.from({ length: 2000 }, () => "NoCoverage"))] });
  const body = issueBody(large, link);
  expect(Buffer.byteLength(body)).toBeLessThan(65_000);
  expect(body).toContain("More results");
  expect(stateOf(body)).toStrictEqual(large);
});

test("an invalid report or missing saved state cannot be read as a clean run", () => {
  expect(() => mergeReports(previous, { ...run, reports: ["{}"] })).toThrow("Expected an object");
  expect(() => stateOf("no state")).toThrow("no saved state");
});

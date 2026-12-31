import { expect, test } from "vitest";
import { issueBody, mergeReports, progressFor, stateOf } from "../scripts/mutation/report.ts";

const link = { url: "https://github.com/agentpages/agentpages/actions/runs/42", sha: "abc123", unfinished: false };
const file = "packages/sqlite/src/a.ts";
const other = "packages/host/src/b.ts";
const mutation = { mutatorName: "ArithmeticOperator", replacement: "a - b", location: { start: { line: 17 } } };

const report = (source: string, statuses: string[]): string =>
  JSON.stringify({ files: { [source]: { mutants: statuses.map((status) => ({ ...mutation, status })) } } });

const single = { full: false, unfinished: false, current: new Set([file, other]), plan: "success", shards: [file] };
const run = { ...single, shards: [file, other], reports: [report(file, ["Survived"]), report(other, ["NoCoverage"])] };
const previous = mergeReports({}, run);

test("each shard contributes survivors and uncovered mutants, ignoring kills, timeouts and non-cutoff errors", () => {
  const statuses = ["Survived", "NoCoverage"];
  const state = mergeReports({}, { ...run, reports: [report(file, [...statuses, "Killed", "Timeout", "RuntimeError", "CompileError"]), report(other, ["Killed"])] });
  expect(state).toStrictEqual({ [file]: statuses.map((status) => ({ file, status, line: 17, mutatorName: mutation.mutatorName, replacement: mutation.replacement })) });
});

test("an incremental run replaces findings, drops a clean or runtime-error file and retains an untested one", () => {
  const clean = mergeReports(previous, { ...single, reports: [report(file, ["Killed"])] });
  expect(clean).toStrictEqual({ [other]: previous[other] });
  expect(mergeReports(clean, { ...single, shards: [other], reports: [report(other, ["Survived"])] })).toMatchObject({ [other]: [{ status: "Survived" }] });
  expect(mergeReports(clean, { ...single, shards: [other], reports: [report(other, ["RuntimeError"])] })).toStrictEqual({});
});

test("only a finished full run clears untested files", () => {
  const full = { ...single, full: true, reports: [JSON.stringify({ config: { mutate: [file] }, files: {} })] };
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
  const small = mergeReports({}, { ...single, reports: [tricky] });
  const saved = issueBody(small, link);
  expect(saved.slice(saved.lastIndexOf("<!-- mutation-state:")).match(/-->/gu)).toHaveLength(1);
  expect(stateOf(saved)).toStrictEqual(small);
  const large = mergeReports({}, { ...single, shards: [other], reports: [report(other, Array.from({ length: 2000 }, () => "NoCoverage"))] });
  const body = issueBody(large, link);
  expect(Buffer.byteLength(body)).toBeLessThan(65_000);
  expect(body).toContain("More results");
  expect(stateOf(body)).toStrictEqual(large);
});

test("an invalid report or missing saved state cannot be read as a clean run", () => {
  expect(() => mergeReports(previous, { ...run, reports: ["{}"] })).toThrow("Expected an object");
  expect(() => stateOf("no state")).toThrow("no saved state");
});

test("an absent shard stays pending through a clean unrelated run until the source reports", () => {
  const crashed = { ...run, full: true, reports: [report(file, ["Killed"])] };
  const state = mergeReports({}, crashed);
  expect(crashed.unfinished).toBe(true);
  expect(state).toStrictEqual({ [other]: "pending" });
  const saved = stateOf(issueBody(state, link));
  const next = mergeReports(saved, { ...single, reports: crashed.reports });
  expect(next).toStrictEqual(state);
  expect(mergeReports(next, { ...single, shards: [other], reports: [report(other, [])] })).toStrictEqual({});
});

test("a report count matching the plan cannot hide a missing source in a batch", () => {
  const partial = { ...single, shards: [`${file} ${other}`], reports: [report(other, ["Killed"])] };
  expect(mergeReports({}, partial)).toStrictEqual({ [file]: "pending" });
  expect(partial.unfinished).toBe(true);
});

test("a failed plan preserves all previous state even on a full run", () => {
  const failed = { ...run, plan: "failure", full: true, reports: [], current: new Set<string>() };
  expect(mergeReports(previous, failed)).toStrictEqual(previous);
  expect(failed.unfinished).toBe(true);
});

test("a deadline cutoff leaves the source pending without reporting a runtime error", () => {
  const cutoff = { ...mutation, status: "RuntimeError", statusReason: "Unfinished: the run stopped before this mutant." };
  const stopped = { ...single, reports: [JSON.stringify({ files: { [file]: { mutants: [cutoff] } } })] };
  expect(mergeReports({}, stopped)).toStrictEqual({ [file]: "pending" });
  expect(stopped.unfinished).toBe(true);
  expect(mergeReports(previous, stopped)).toStrictEqual(previous);
});

test("an incremental run drops deleted files while keeping the summary of a truncated issue", () => {
  const summary = "Additional files pending a full run";
  const state = mergeReports({ ...previous, [summary]: 40 }, { ...single, current: new Set([other]), reports: [], shards: [] });
  expect(state).toStrictEqual({ [other]: previous[other], [summary]: 40 });
});

const cache = { open: [other], ref: "refs/heads/main", sha: "head" };

test("a completed plan advances main even with no shards and keeps open sources until they report clean", () => {
  const none = { ...single, reports: [], shards: [] };
  expect(progressFor(none, cache)).toStrictEqual({ sources: [other], verified: "head" });
  const open = progressFor(run, { ...cache, open: [] });
  expect(open.sources).toStrictEqual([file, other]);
  const clean = { ...single, reports: [report(file, [])] };
  expect(progressFor(clean, { ...cache, open: open.sources })).toStrictEqual({ sources: [other], verified: "head" });
});

test("a different branch, unfinished marker, plan failure or missing shard cannot advance verification", () => {
  expect(progressFor(run, { ...cache, ref: "refs/heads/topic" }).verified).toBeUndefined();
  expect(progressFor({ ...run, unfinished: true }, cache).verified).toBeUndefined();
  expect(progressFor({ ...run, plan: "failure" }, cache).verified).toBeUndefined();
  expect(progressFor({ ...run, reports: [] }, cache).verified).toBeUndefined();
  expect(progressFor({ ...run, shards: [`${file} ${other}`] }, cache).verified).toBeUndefined();
});

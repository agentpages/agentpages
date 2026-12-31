import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { stringList } from "../shared.ts";
import { LEARNED, openSources, saveProgress } from "./memory.ts";
import { mutatedSources } from "./sources.ts";

const ADDITIONAL = "Additional files pending a full run";
const TITLE = "Mutation survivors on main";
const STATUSES = new Set(["Survived", "NoCoverage", "CompileError", "RuntimeError"]);

interface Finding {
  file: string;
  line: number;
  mutatorName: string;
  replacement: string;
  status: string;
}

type Items = Finding[] | number | "pending";
type State = Record<string, Items>;

interface Result {
  file: string;
  findings: Finding[];
  pending: boolean;
}

interface Run {
  full: boolean;
  unfinished: boolean;
  reports: string[];
  shards: string[];
  current: Set<string>;
  plan: string | undefined;
}

interface Link {
  sha: string;
  url: string;
  unfinished: boolean;
}

const record = (value: unknown): Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new TypeError("Expected an object in mutation data.");
  return Object.fromEntries(Object.entries(value));
};

const list = (value: unknown): unknown[] => {
  if (!Array.isArray(value)) throw new TypeError("Expected a list in mutation data.");
  return value;
};

const finding = (file: string, value: unknown): Finding => {
  const { line, mutatorName, replacement, status } = record(value);
  if (typeof line !== "number" || typeof mutatorName !== "string" || typeof replacement !== "string" || typeof status !== "string") {
    throw new TypeError(`Invalid mutation result for ${file}`);
  }
  return { file, line, mutatorName, replacement, status };
};

const results = (result: Result, value: unknown): void => {
  const { file } = result;
  const mutant = record(value);
  if (typeof mutant.status !== "string") throw new TypeError(`Missing mutant status for ${file}`);
  if (!STATUSES.has(mutant.status)) return;
  if (mutant.status === "RuntimeError" && typeof mutant.statusReason === "string" && mutant.statusReason.startsWith("Unfinished:")) {
    result.pending = true;
    return;
  }
  const { line } = record(record(mutant.location).start);
  result.findings.push(finding(file, { ...mutant, line }));
};

const tested = (json: string): Result[] => {
  const report = record(JSON.parse(json));
  const files = record(report.files);
  const requested = report.config === undefined ? [] : list(record(report.config).mutate);
  const sources = new Set([...Object.keys(files), ...requested.filter((file): file is string => typeof file === "string")]);
  return [...sources].map((file) => {
    const mutants = Object.hasOwn(files, file) ? list(record(files[file]).mutants) : [];
    const result: Result = { file, findings: [], pending: false };
    for (const mutant of mutants) results(result, mutant);
    return result;
  });
};

const pendingSources = (run: Run, resultsByFile: Map<string, Result>): string[] => {
  const sources = run.shards.flatMap((shard) => shard.split(" "));
  const missing = sources.filter((file) => !resultsByFile.has(file));
  const incomplete = [...resultsByFile.values()].filter(({ pending }) => pending).map(({ file }) => file);
  return [...missing, ...incomplete];
};

const update = (files: Map<string, Items>, { file, findings, pending }: Result): void => {
  if (findings.length > 0) files.set(file, findings);
  else if (!pending) files.delete(file);
};

export const mergeReports = (previous: State, run: Run): State => {
  if (run.plan === "failure") {
    run.unfinished = true;
    return previous;
  }
  const covered = new Map(run.reports.flatMap(tested).map((result) => [result.file, result]));
  const pending = pendingSources(run, covered);
  run.unfinished ||= run.shards.length !== run.reports.length || pending.length > 0;
  const files = new Map(Object.entries(previous));
  if (run.full && !run.unfinished) files.clear();
  covered.forEach((result) => {
    update(files, result);
  });
  for (const file of pending) files.set(file, files.get(file) ?? "pending");
  return Object.fromEntries([...files].filter(([file]) => file === ADDITIONAL || run.current.has(file)));
};

const count = (items: Items): number => {
  if (items === "pending") return 1;
  return typeof items === "number" ? items : items.length;
};

const packed = (state: State): string => JSON.stringify({ gzip: gzipSync(JSON.stringify(state)).toString("base64") });

const embedded = (state: State): string => {
  const json = JSON.stringify(state).replaceAll("--", "\\u002d\\u002d");
  if (Buffer.byteLength(json) < 40_000) return json;
  const compressed = packed(state);
  if (compressed.length < 40_000) return compressed;
  const counts = packed(Object.fromEntries(Object.entries(state).map(([file, items]) => [file, count(items)])));
  return counts.length < 40_000 ? counts : JSON.stringify({ [ADDITIONAL]: Object.keys(state).length });
};

const itemsOf = (file: string, items: unknown): Items => {
  if (typeof items === "number" || items === "pending") return items;
  return list(items).map((item) => finding(file, item));
};

export const stateOf = (body: string): State => {
  const json = /<!-- mutation-state: (\{[^\n]*\}) -->\s*$/u.exec(body)?.[1];
  if (json === undefined) throw new TypeError("Mutation issue has no saved state.");
  const data = record(JSON.parse(json));
  const entries = typeof data.gzip === "string" ? record(JSON.parse(gunzipSync(Buffer.from(data.gzip, "base64")).toString())) : data;
  return Object.fromEntries(Object.entries(entries).map(([file, items]) => [file, itemsOf(file, items)]));
};

const code = (value: string): string => `\`${value.replaceAll(/\s+/gu, " ").replaceAll("`", "ˋ").slice(0, 160)}\``;

const details = ({ line, status, mutatorName, replacement }: Finding): string =>
  `- L${line} · ${status} · ${code(mutatorName)} → ${code(JSON.stringify(replacement))}\n`;

function* sections(state: State): Generator<string> {
  for (const [file, items] of Object.entries(state)) {
    yield `\n### ${code(file)} (${count(items)})\n\n`;
    if (items === "pending") yield "Pending a completed shard.\n";
    else if (typeof items === "number") yield "See the shard report for details.\n";
    else yield* items.map(details);
  }
}

export const issueBody = (state: State, link: Link): string => {
  const saved = `\n<!-- mutation-state: ${embedded(state)} -->`;
  const warning = link.unfinished ? "**One or more shards did not finish.**\n\n" : "";
  let body = `${warning}[Mutation run](${link.url}) for ${link.sha}. Reproduce with \`pnpm test:mutation <file>\`.\n`;
  let remaining = 64_000 - Buffer.byteLength(body + saved);
  for (const section of sections(state)) {
    remaining -= Buffer.byteLength(section);
    if (remaining < 0) return `${body}\nMore results in the run artifacts.\n${saved}`;
    body += section;
  }
  return body + saved;
};

const gh = (...args: string[]): string => execFileSync("gh", args, { encoding: "utf8" }).trim();

const openIssue = (): string =>
  gh("issue", "list", "--state", "open", "--label", "mutation", "--search", `"${TITLE}" in:title`, "--json", "number,title", "--jq", `.[] | select(.title == "${TITLE}") | .number`);

const publish = (issue: string, body: string): void => {
  gh("label", "create", "mutation", "--force", "--color", "b60205", "--description", "Mutation testing on main");
  if (issue === "") gh("issue", "create", "--title", TITLE, "--body", body, "--label", "mutation");
  else gh("issue", "edit", issue, "--body", body);
};

const readRun = (): Run => {
  const reports = globSync("reports/*.json", { cwd: LEARNED }).map((file) => readFileSync(`${LEARNED}/${file}`, "utf8"));
  const { MUTATION_SHARDS, MUTATION_PLAN, MUTATION_FULL } = process.env;
  const shards = MUTATION_PLAN === "failure" ? [] : stringList(String(MUTATION_SHARDS));
  const unfinished = globSync("unfinished/*", { cwd: LEARNED }).length > 0;
  return { full: MUTATION_FULL === "true", reports, shards, current: new Set(mutatedSources()), plan: MUTATION_PLAN, unfinished };
};

interface Cache {
  open: string[];
  ref: string | undefined;
  sha: string | undefined;
}

export const progressFor = (run: Run, { open, ref, sha }: Cache) => {
  const previous = Object.fromEntries(open.map((file) => [file, 1]));
  const state = mergeReports(previous, run);
  const complete = ref === "refs/heads/main" && run.plan === "success" && !run.unfinished;
  return { sources: Object.keys(state), verified: complete ? sha : undefined };
};

const main = (): void => {
  const run = readRun();
  if (process.argv[2] === "remember") {
    const { sources, verified } = progressFor(run, { open: openSources(), ref: process.env.GITHUB_REF, sha: process.env.GITHUB_SHA });
    saveProgress(sources, verified);
    return;
  }
  const issue = openIssue();
  const previous = issue === "" ? {} : stateOf(gh("issue", "view", issue, "--json", "body", "--jq", ".body"));
  const state = mergeReports(previous, run);
  const { GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_SHA } = process.env;
  const url = `https://github.com/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
  if (Object.keys(state).length > 0 || run.unfinished) {
    publish(issue, issueBody(state, { url, sha: String(GITHUB_SHA), unfinished: run.unfinished }));
    process.exitCode = 1;
  } else if (issue !== "") gh("issue", "close", issue, "--comment", `[Clean mutation run](${url})`);
};

if (import.meta.main) main();

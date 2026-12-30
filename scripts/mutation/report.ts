import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { LEARNED } from "./memory.ts";

const TITLE = "Mutation survivors on main";
const STATUSES = new Set(["Survived", "NoCoverage", "CompileError", "RuntimeError"]);

interface Finding {
  file: string;
  line: number;
  mutatorName: string;
  replacement: string;
  status: string;
}

type State = Record<string, Finding[] | number>;

interface Run {
  full: boolean;
  unfinished: boolean;
  reports: string[];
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

const results = (file: string, value: unknown): Finding[] => {
  const mutant = record(value);
  if (typeof mutant.status !== "string") throw new TypeError(`Missing mutant status for ${file}`);
  if (!STATUSES.has(mutant.status)) return [];
  const { line } = record(record(mutant.location).start);
  return [finding(file, { ...mutant, line })];
};

const tested = (json: string): [string, Finding[]][] => {
  const report = record(JSON.parse(json));
  const files = record(report.files);
  const requested = report.config === undefined ? [] : list(record(report.config).mutate);
  const sources = new Set([...Object.keys(files), ...requested.filter((file): file is string => typeof file === "string")]);
  return [...sources].map((file) => {
    const mutants = Object.hasOwn(files, file) ? list(record(files[file]).mutants) : [];
    return [file, mutants.flatMap((mutant) => results(file, mutant))];
  });
};

export const mergeReports = (previous: State, run: Run): State => {
  const files = new Map(Object.entries(run.full && !run.unfinished ? {} : previous));
  for (const [file, findings] of run.reports.flatMap(tested)) {
    if (findings.length === 0) files.delete(file);
    else files.set(file, findings);
  }
  return Object.fromEntries(files);
};

const count = (items: Finding[] | number): number => typeof items === "number" ? items : items.length;

const packed = (state: State): string => JSON.stringify({ gzip: gzipSync(JSON.stringify(state)).toString("base64") });

const embedded = (state: State): string => {
  const json = JSON.stringify(state).replaceAll("--", "\\u002d\\u002d");
  if (Buffer.byteLength(json) < 40_000) return json;
  const compressed = packed(state);
  if (compressed.length < 40_000) return compressed;
  const counts = packed(Object.fromEntries(Object.entries(state).map(([file, items]) => [file, count(items)])));
  return counts.length < 40_000 ? counts : JSON.stringify({ "Additional files pending a full run": Object.keys(state).length });
};

export const stateOf = (body: string): State => {
  const json = /<!-- mutation-state: (\{[^\n]*\}) -->\s*$/u.exec(body)?.[1];
  if (json === undefined) throw new TypeError("Mutation issue has no saved state.");
  const data = record(JSON.parse(json));
  const entries = typeof data.gzip === "string" ? record(JSON.parse(gunzipSync(Buffer.from(data.gzip, "base64")).toString())) : data;
  return Object.fromEntries(Object.entries(entries).map(([file, items]) => [file, typeof items === "number" ? items : list(items).map((item) => finding(file, item))]));
};

const code = (value: string): string => `\`${value.replaceAll(/\s+/gu, " ").replaceAll("`", "ˋ").slice(0, 160)}\``;

const details = ({ line, status, mutatorName, replacement }: Finding): string =>
  `- L${line} · ${status} · ${code(mutatorName)} → ${code(JSON.stringify(replacement))}\n`;

function* sections(state: State): Generator<string> {
  for (const [file, items] of Object.entries(state)) {
    yield `\n### ${code(file)} (${count(items)})\n\n`;
    if (typeof items === "number") yield "See the shard report for details.\n";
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
  const missing = MUTATION_PLAN === "failure" || (MUTATION_SHARDS !== undefined && reports.length !== list(JSON.parse(MUTATION_SHARDS)).length);
  return { full: MUTATION_FULL === "true", reports, unfinished: missing || globSync("unfinished/*", { cwd: LEARNED }).length > 0 };
};

const main = (): void => {
  const run = readRun();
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

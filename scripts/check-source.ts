import { readFileSync } from "node:fs";
import { parseSync } from "oxc-parser";
import { failOn, trackedFiles } from "./shared.ts";

interface Comment {
  type: string;
  value: string;
  start: number;
}

interface Finding {
  offset: number;
  message: string;
}

const suppression = /(oxlint|eslint)-(disable|enable)|@ts-(ignore|expect-error|nocheck)|Stryker (disable|restore)/u;

const isSuppression = (comment: Comment): boolean => suppression.test(comment.value);

const isApiDoc = (comment: Comment): boolean => comment.type === "Block" && comment.value.startsWith("*");

const citesExternalSource = (comment: Comment): boolean => /https?:\/\//u.test(comment.value);

const commentFinding = (comment: Comment): Finding[] => {
  if (isSuppression(comment)) return [{ offset: comment.start, message: "remove this suppression and fix the code" }];
  if (isApiDoc(comment) || citesExternalSource(comment)) return [];
  return [{ offset: comment.start, message: "remove this comment; rename, extract or type the code instead" }];
};

const isNode = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const nodesIn = (value: unknown): Record<string, unknown>[] =>
  isNode(value) ? [value, ...Object.values(value).flatMap(nodesIn)] : [];

const dynamicImportFinding = (node: Record<string, unknown>): Finding[] =>
  node.type === "ImportExpression" && typeof node.start === "number"
    ? [{ offset: node.start, message: "use a static import" }]
    : [];

const isCall = (node: Record<string, unknown>): boolean => node.type === "CallExpression" || node.type === "NewExpression";

const spreadArguments = (node: Record<string, unknown>): Record<string, unknown>[] =>
  isCall(node) && Array.isArray(node.arguments) ? node.arguments.filter(isNode).filter((argument) => argument.type === "SpreadElement") : [];

/** A call takes its arguments on the stack, so spreading a long list into one throws. Clients control what these packages read. */
const SPREAD_FREE = /^packages\/(prose|server)\/src\//u;

const spreadFinding =
  (file: string) =>
  (node: Record<string, unknown>): Finding[] =>
    SPREAD_FREE.test(file)
      ? spreadArguments(node).map((spread) => ({ offset: Number(spread.start), message: "pass the list itself; a spread argument overflows the stack on a long one" }))
      : [];

const rootName = (node: unknown): string => {
  if (!isNode(node)) return "";
  if (node.type === "Identifier") return String(node.name);
  return rootName(node.type === "MemberExpression" ? node.object : node.callee);
};

const isTimeoutKey = (property: unknown): boolean => isNode(property) && isNode(property.key) && property.key.name === "timeout";

const setsTimeout = (argument: Record<string, unknown>, index: number): boolean =>
  (index === 2 && typeof argument.value === "number") || (Array.isArray(argument.properties) && argument.properties.some(isTimeoutKey));

/** Under Stryker, scripts/mutation/dry-run.ts sets every test's time limit, and a limit a test sets itself overrides it. */
const timeoutFinding = (node: Record<string, unknown>): Finding[] =>
  node.type === "CallExpression" && ["test", "it", "describe"].includes(rootName(node.callee)) && Array.isArray(node.arguments) && node.arguments.filter(isNode).some(setsTimeout)
    ? [{ offset: Number(node.start), message: "leave the time limit to testTimeout in vitest.config.ts" }]
    : [];

const lineOf = (source: string, offset: number): number => source.slice(0, offset).split("\n").length;

const findingsIn = (file: string): string[] => {
  const source = readFileSync(file, "utf8");
  const { program, comments } = parseSync(file, source);
  const written = comments.filter(({ start }) => start !== program.hashbang?.start);
  const nodes = nodesIn(program);
  return [...written.flatMap(commentFinding), ...nodes.flatMap(dynamicImportFinding), ...nodes.flatMap(spreadFinding(file)), ...nodes.flatMap(timeoutFinding)].map(
    (finding) => `${file}:${String(lineOf(source, finding.offset))}: ${finding.message}`,
  );
};

const problems = trackedFiles("*.ts", "*.js", "*.mjs").flatMap(findingsIn);

failOn(problems);

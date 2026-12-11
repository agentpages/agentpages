import { readFileSync } from "node:fs";
import { duplicates, failOn, trackedFiles } from "./shared.ts";
import { caseTitles, testTitles } from "./titles.ts";

const tag = /\[([A-Z]+-\d+)\]/gu;

const tagsIn = (text: string): string[] => [...text.matchAll(tag)].map((match) => match[1] ?? "");

const read = (file: string): string => readFileSync(file, "utf8");

const linesOf = (file: string): string[] => read(file).split("\n").filter((line) => line !== "");

interface Feature {
  id: string;
  status: string;
}

const featureRow = /^\| ([A-Z]+-\d+) \|.*\| (Built|Planned) \|$/gmu;

const features = [...read("spec/features.md").matchAll(featureRow)].map(([, id = "", status = ""]): Feature => ({ id, status }));

const specTags = tagsIn(read("spec/agentpages.md").split("## 1. Scope")[1] ?? "");
const required = new Set(specTags);
const known = new Set([...required, ...features.map(({ id }) => id)]);

interface Titled {
  file: string;
  title: string;
}

const titled = (files: string[], titlesIn: (file: string) => string[]): Titled[] =>
  files.flatMap((file) => titlesIn(file).map((title) => ({ file, title })));

const tests = [
  ...titled(trackedFiles("tests/*.ts", "browser/*.ts"), testTitles),
  ...titled(trackedFiles("packages/conformance/src/*.ts"), caseTitles),
];

const leadingTags = (title: string): string[] => tagsIn(/^(?:\[[A-Z]+-\d+\] )+/u.exec(title)?.[0] ?? "");

const tested = new Set(tests.flatMap(({ title }) => leadingTags(title)));
const untagged = tests.filter(({ title }) => leadingTags(title).length === 0);
const untested = new Set(linesOf("spec/untested.txt"));
const exempt = linesOf("spec/untagged.txt");

const problems = [
  ...duplicates(specTags).map((id) => `${id}: tagged more than once in the spec`),
  ...[...required].filter((id) => !tested.has(id) && !untested.has(id)).map((id) => `${id}: no test names it`),
  ...[...tested].filter((id) => !known.has(id)).map((id) => `${id}: named by a test but not in the spec`),
  ...duplicates(features.map(({ id }) => id)).map((id) => `${id}: more than one feature`),
  ...features.filter(({ id }) => required.has(id)).map(({ id }) => `${id}: both a requirement of the spec and a feature`),
  ...untagged.filter(({ file }) => !exempt.includes(file)).map(({ file, title }) => `${file}: a test that starts with no tag: ${title}`),
  ...exempt.filter((file) => untagged.every((test) => test.file !== file)).map((file) => `${file}: in untagged.txt but has no test without a tag`),
  ...features.filter(({ id, status }) => status === "Built" && !tested.has(id)).map(({ id }) => `${id}: marked Built but no test names it`),
  ...features.filter(({ id, status }) => status === "Planned" && tested.has(id)).map(({ id }) => `${id}: now tested, mark it Built`),
  ...[...untested].filter((id) => !required.has(id)).map((id) => `${id}: in untested.txt but not in the spec`),
  ...[...untested].filter((id) => tested.has(id)).map((id) => `${id}: now tested, remove it from untested.txt`),
];

failOn(problems);

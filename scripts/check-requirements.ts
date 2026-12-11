import { readFileSync } from "node:fs";
import { failOn, trackedFiles } from "./shared.ts";

const tag = /\[([A-Z]+-\d+)\]/gu;

const tagsIn = (text: string): string[] => [...text.matchAll(tag)].map((match) => match[1] ?? "");

const read = (file: string): string => readFileSync(file, "utf8");

const duplicates = (items: string[]): string[] => items.filter((item, index) => items.indexOf(item) !== index);

interface Feature {
  id: string;
  status: string;
}

const featureRow = /^\| (DOC-\d+) \|.*\| (Built|Planned) \|$/gmu;

const features = [...read("spec/features.md").matchAll(featureRow)].map(([, id = "", status = ""]): Feature => ({ id, status }));

const specTags = tagsIn(read("spec/agentpages.md").split("## 1. Scope")[1] ?? "");
const required = new Set(specTags);
const known = new Set([...required, ...features.map(({ id }) => id)]);
const tested = new Set(trackedFiles("*.test.ts", "*.spec.ts").flatMap((file) => tagsIn(read(file))));
const untested = new Set(read("spec/untested.txt").split("\n").filter((line) => line !== ""));

const problems = [
  ...duplicates(specTags).map((id) => `${id}: tagged more than once in the spec`),
  ...[...required].filter((id) => !tested.has(id) && !untested.has(id)).map((id) => `${id}: no test names it`),
  ...[...tested].filter((id) => !known.has(id)).map((id) => `${id}: named by a test but not in the spec`),
  ...duplicates(features.map(({ id }) => id)).map((id) => `${id}: more than one feature`),
  ...features.filter(({ id, status }) => status === "Built" && !tested.has(id)).map(({ id }) => `${id}: marked Built but no test names it`),
  ...features.filter(({ id, status }) => status === "Planned" && tested.has(id)).map(({ id }) => `${id}: now tested, mark it Built`),
  ...[...untested].filter((id) => !required.has(id)).map((id) => `${id}: in untested.txt but not in the spec`),
  ...[...untested].filter((id) => tested.has(id)).map((id) => `${id}: now tested, remove it from untested.txt`),
];

failOn(problems);

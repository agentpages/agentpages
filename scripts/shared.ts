import { execFileSync } from "node:child_process";

export const gitLines = (...args: string[]): string[] =>
  execFileSync("git", args, { encoding: "utf8" })
    .split("\n")
    .filter((file) => file !== "");

export const trackedFiles = (...patterns: string[]): string[] => gitLines("ls-files", "--cached", "--others", "--exclude-standard", ...patterns);

export const untracked = (): string[] => gitLines("ls-files", "--others", "--exclude-standard");

export const changedFiles = (base: string, local: boolean): string[] => [
  ...gitLines("diff", "--name-only", "--no-renames", "--merge-base", base),
  ...(local ? untracked() : []),
];

export const stringList = (json: string): string[] => {
  const value: unknown = JSON.parse(json);
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === "string")) throw new TypeError("Expected a list of strings.");
  return value;
};

export const duplicates = (items: string[]): string[] => items.filter((item, index) => items.indexOf(item) !== index);

export const failOn =(problems: string[]): void => {
  problems.forEach((problem) => {
    console.error(problem);
  });
  process.exitCode = problems.length === 0 ? 0 : 1;
};

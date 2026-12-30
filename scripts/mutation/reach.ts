import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { type ExportNamedDeclaration, type ImportDeclaration, parseSync, type Statement } from "oxc-parser";
import { trackedFiles } from "../shared.ts";
import { DRY_RUN, entries, isDom, SCREEN } from "./sources.ts";

const imported = (item: ImportDeclaration): string[] => {
  const types = item.specifiers.length > 0 && item.specifiers.every((part) => part.type === "ImportSpecifier" && part.importKind === "type");
  return item.importKind === "type" || types ? [] : [item.source.value];
};

const exported = (item: ExportNamedDeclaration): string[] => {
  const types = item.specifiers.length > 0 && item.specifiers.every((part) => part.exportKind === "type");
  return item.source === null || item.exportKind === "type" || types ? [] : [item.source.value];
};

const runtimeSource = (item: Statement): string[] => {
  if (item.type === "ImportDeclaration") return imported(item);
  if (item.type === "ExportAllDeclaration") return item.exportKind === "type" ? [] : [item.source.value];
  return item.type === "ExportNamedDeclaration" ? exported(item) : [];
};

const localFile = (target: string): string => {
  const candidates = [target, target.replace(/\.js$/u, ".ts"), `${target}.ts`, path.join(target, "index.ts")];
  const file = candidates.find((candidate) => statSync(candidate, { throwIfNoEntry: false })?.isFile() === true);
  if (file === undefined) throw new Error(`Unresolved local import: ${target}`);
  return file;
};

const resolveFrom = (file: string, target: string): string[] => {
  if (target.startsWith(".")) return [localFile(path.join(path.dirname(file), target))];
  const entry = entries.get(target);
  if (entry !== undefined) return [entry];
  if (/^(?:@agentpages|agentpages)\//u.test(target)) throw new Error(`Unknown workspace entry: ${target}`);
  return [];
};

export const runtimeImports = (file: string, code: string): string[] => {
  const { program, errors, module } = parseSync(file, code);
  if (errors.length > 0 || module.dynamicImports.length > 0) throw new Error(`Cannot determine imports of ${file}`);
  return program.body.flatMap(runtimeSource).flatMap((target) => resolveFrom(file, target));
};

const dependencies = (file: string): string[] => {
  const imports = runtimeImports(file, readFileSync(file, "utf8"));
  if (file === "tests/support/sqlite.ts") imports.push("tests/support/holder.ts", "tests/support/sources.ts");
  if (file.endsWith(".test.ts")) imports.push(DRY_RUN);
  if (isDom(file) && file.endsWith(".test.ts")) imports.push(SCREEN);
  return imports;
};

export const testFiles = (): string[] => trackedFiles("tests/*.test.ts", "packages/*.test.ts").filter(existsSync);

const readGraph = () => {
  const tests = testFiles();
  const importers = new Map<string, string[]>();
  const files = new Set(tests);
  for (const file of files) {
    for (const dependency of dependencies(file)) {
      files.add(dependency);
      importers.set(dependency, [...(importers.get(dependency) ?? []), file]);
    }
  }
  return { tests, importers };
};

let graph: ReturnType<typeof readGraph> | undefined;

/** Follow imports backwards from each source, including cycles and shared setup files. */
export const testsReaching = (sources: string[]): string[] => {
  graph ??= readGraph();
  const { tests, importers } = graph;
  const reached = new Set(sources);
  for (const file of reached) {
    for (const importer of importers.get(file) ?? []) reached.add(importer);
  }
  return tests.filter((test) => reached.has(test));
};

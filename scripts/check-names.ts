import { readFileSync } from "node:fs";
import { parseSync } from "oxc-parser";
import { duplicates, failOn, trackedFiles } from "./shared.ts";

interface Declared {
  name: string;
  file: string;
}

interface Word {
  word: string;
  types: string[];
}

const read = (file: string): string => readFileSync(file, "utf8");

const typesIn = (file: string): Declared[] =>
  parseSync(file, read(file)).program.body.flatMap((statement) => {
    if (statement.type !== "ExportNamedDeclaration") return [];
    const { declaration } = statement;
    if (declaration?.type !== "TSInterfaceDeclaration" && declaration?.type !== "TSTypeAliasDeclaration") return [];
    return [{ name: declaration.id.name, file }];
  });

const declared = trackedFiles("packages/*/src/*.ts").flatMap(typesIn);
const names = declared.map(({ name }) => name);

const filesOf = (type: string): string => declared.flatMap(({ name, file }) => (name === type ? [file] : [])).join(", ");

const glossaryRow = /^\| \*\*(.+?)\*\* \| (.*?) ?\| .+ \|$/gmu;

const words = [...read("spec/glossary.md").matchAll(glossaryRow)].map(([, word = "", types = ""]): Word => ({
  word,
  types: [...types.matchAll(/`(\w+)`/gu)].map(([, name = ""]) => name),
}));

const explained = words.flatMap(({ types }) => types);
const inSpec = [...read("spec/agentpages.md").matchAll(/^(?:type|interface) (\w+)/gmu)].map(([, name = ""]) => name);

failOn([
  ...new Set(duplicates(names).map((name) => `${name}: an exported type with more than one meaning: ${filesOf(name)}`)),
  ...duplicates(words.map(({ word }) => word)).map((word) => `${word}: in the glossary twice`),
  ...duplicates(explained).map((name) => `${name}: the type of two words of the glossary`),
  ...explained.filter((name) => !names.includes(name)).map((name) => `${name}: in the glossary, but no package exports it`),
  ...words.filter(({ word, types }) => names.includes(word) && !types.includes(word)).map(({ word }) => `${word}: a word of the glossary that does not list the type of that name`),
  ...inSpec.filter((name) => !explained.includes(name)).map((name) => `${name}: declared by the spec, but the type of no word of the glossary`),
]);

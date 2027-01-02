import { execFile } from "node:child_process";
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";

const FOLDER = resolve("reports/snippets");

/** What a snippet may leave out: the declaration of a name it uses, and the function it returns from. */
const LEFT_OUT = /error TS(?:2304|18004|1108|2552):/u;

const CONFIG = {
  extends: "../../tsconfig.base.json",
  compilerOptions: { noImplicitAny: false, moduleDetection: "force", types: ["node"], declaration: false, isolatedDeclarations: false },
  include: ["*.ts"],
};

const snippetsOf = (readme: string): string[] => [...readme.matchAll(/^```ts\n(.*?)^```$/gmsu)].map(([, code = ""]) => code);

/** What the compiler says is wrong with these snippets, each line with the name of its snippet. */
const problemsOf = async (snippets: [string, string][]): Promise<string[]> => {
  rmSync(FOLDER, { recursive: true, force: true });
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(join(FOLDER, "tsconfig.json"), JSON.stringify(CONFIG));
  snippets.forEach(([name, code]) => {
    writeFileSync(join(FOLDER, `${name}.ts`), code);
  });
  const output = await new Promise<string>((done) => {
    execFile(resolve("node_modules/.bin/tsc"), ["--noEmit", "--pretty", "false", "-p", FOLDER], (_error, said) => {
      done(said);
    });
  });
  return output.split("\n").filter((line) => line.includes("error TS") && !LEFT_OUT.test(line));
};

const SNIPPETS = globSync("packages/*/README.md").flatMap((readme) =>
  snippetsOf(readFileSync(readme, "utf8")).map((code, index): [string, string] => [`${basename(dirname(readme))}-${index}`, code]),
);

test("[PKG-11] the code in the README of each package compiles", async () => {
  expect(SNIPPETS.map(([name]) => name)).toContain("server-0");
  expect(await problemsOf(SNIPPETS)).toStrictEqual([]);
});

test("[PKG-11] a snippet that leaves out what an option needs does not compile", async () => {
  const problems = await problemsOf([["lacking", 'import { open } from "@agentpages/cli";\n\nconst app = await open({ storage });\n']]);

  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("missing the following properties");
});

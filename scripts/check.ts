import { exec } from "node:child_process";
import manifest from "../package.json" with { type: "json" };
import { failOn } from "./shared.ts";

/** Every check that only reads what `pnpm build` wrote. A new lint is one of them by its name. */
const checks = Object.keys(manifest.scripts).filter((name) => /^(?:lint(?::.+)?|typecheck|test|size)$/u.test(name));

const packages = new Set(["lint:api", "lint:packages"]);

const selected = (mode: string | undefined): string[] => {
  if (mode === undefined) return checks;
  if (mode === "packages") return checks.filter((check) => packages.has(check));
  if (mode === "lint") return checks.filter((check) => check !== "test" && !packages.has(check));
  throw new Error(`Unknown check group: ${mode}`);
};

const group = selected(process.argv[2]);

/** Runs a script of package.json and gives what it printed if it failed. */
const problemsOf = (script: string): Promise<string[]> =>
  new Promise((resolve) => {
    const started = performance.now();
    exec(`pnpm ${script}`, { maxBuffer: Infinity }, (error, ...output) => {
      console.log(`${error === null ? "passed" : "FAILED"} ${script} (${((performance.now() - started) / 1000).toFixed(1)} s)`);
      resolve(error === null ? [] : [`\n===== pnpm ${script} =====\n${output.join("")}`]);
    });
  });

const problems = await problemsOf("build");

failOn(problems.length > 0 ? problems : (await Promise.all(group.map(problemsOf))).flat());

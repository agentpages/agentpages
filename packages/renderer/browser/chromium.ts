import { type ChildProcess, fork } from "node:child_process";
import { mkdtempSync, rm } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** What of the environment a browser needs. The rest, which may hold secrets, does not reach it. */
const PASSED = new Set(["PATH", "HOME", "LANG", "SystemRoot", "LOCALAPPDATA", "XDG_CACHE_HOME", "PLAYWRIGHT_BROWSERS_PATH"]);

const environment = (folder: string): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => PASSED.has(name))),
  TMPDIR: folder,
  TEMP: folder,
});

/**
 * Starts the process of one render of a page of `deployment`, an origin. What it writes is in a folder that is removed
 * with it, its memory is bounded, and it ends when this process does.
 */
export const startChromium = (deployment: string): ChildProcess => {
  const folder = mkdtempSync(join(tmpdir(), "agentpages-render-"));
  const child = fork(new URL("worker.js", import.meta.url), [deployment], {
    env: environment(folder),
    execArgv: ["--max-old-space-size=512"],
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  child.once("exit", () => {
    rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }, () => {});
  });
  return child;
};

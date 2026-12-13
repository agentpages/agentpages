import { footprintIn, type RenderProcess, treeMemory, treePids } from "@agentpages/renderer";
import { execFile, fork } from "node:child_process";
import { rm } from "node:fs";
import { folderOf } from "./folder.js";

/** What of the environment a browser needs. The rest, which may hold secrets, does not reach it. */
const PASSED = new Set(["PATH", "HOME", "TMPDIR", "TEMP", "LANG", "SystemRoot", "LOCALAPPDATA", "XDG_CACHE_HOME", "PLAYWRIGHT_BROWSERS_PATH"]);

const environment = (): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(process.env).filter(([name]) => PASSED.has(name)));

const outputOf = (command: string, args: string[]): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(command, args, { maxBuffer: Infinity }, (error, output) => {
      if (error instanceof Error) reject(error);
      else resolve(output);
    });
  });

const processes = (): Promise<string> => outputOf("ps", ["-axo", "pid=,ppid=,rss="]);

const resident = async (pid: number): Promise<number> => treeMemory(await processes(), pid);

/** macOS compresses the memory a process leaves alone, and `ps` does not count that. */
const footprint = async (pid: number): Promise<number> => {
  const pids = treePids(await processes(), pid);
  return footprintIn(await outputOf("footprint", ["-f", "bytes", "--noCategories", ...pids.flatMap((id) => ["-p", String(id)])]));
};

const memoryOf = process.platform === "darwin" ? footprint : resident;

const LONGEST_COMPLAINT = 300;

/**
 * Starts the process of one render of a page of `deployment`, an origin. It ends when this process does, and the folder
 * it writes to is removed with it. Its own JavaScript heap has at most 512 MB. The renderer bounds the memory of it and
 * its browser together.
 */
export const startChromium = (deployment: string): RenderProcess => {
  const child = fork(new URL("worker.js", import.meta.url), [deployment], {
    env: environment(),
    execArgv: ["--max-old-space-size=512"],
    stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  const said = { text: "" };
  child.stderr?.on("data", (chunk) => {
    said.text = `${said.text}${String(chunk)}`.slice(0, LONGEST_COMPLAINT);
  });
  child.once("exit", () => {
    rm(folderOf(child.pid), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }, () => {});
  });
  return Object.assign(child, {
    memory: () => memoryOf(Number(child.pid)),
    complaint: () => said.text.trim().replace(/\n.*/su, ""),
  });
};

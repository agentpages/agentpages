import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Deployment } from "../../tests/support/agent.ts";
import { freePort } from "../../tests/support/sockets.ts";

const BIN = fileURLToPath(new URL("../../packages/agentpages/bin/agentpages.js", import.meta.url));

export interface Command extends Deployment {
  /** The process. */
  pid: number;
  /** The link that signs a browser in. */
  signin: string;
  /** What it told a person when it started. */
  said: string;
  /** The log since the command started, one JSON object a line. */
  log: () => string;
  stop: () => Promise<void>;
}

const signinLink = /http:\S+\/signin#(?<token>\S+)\s/u;

/** The sign-in link and its token, once the command printed them. */
const printedBy = (child: ChildProcess): Promise<RegExpExecArray> =>
  new Promise((resolve, reject) => {
    let said = "";
    child.stderr?.on("data", (text) => {
      said += String(text);
      const link = signinLink.exec(said);
      if (link !== null) resolve(link);
    });
    child.once("exit", () => {
      reject(new Error(`The command ended: ${said}`));
    });
  });

/** Runs the built command on a free port, with a new data directory whose name starts with `name`. What it is given of the environment can be changed. */
export const startCommand = async (name: string, environment: NodeJS.ProcessEnv = {}): Promise<Command> => {
  const [port, data] = [await freePort(), mkdtempSync(join(tmpdir(), `agentpages-${name}-`))];
  const child = spawn(process.execPath, [BIN, "--port", String(port), "--data", data], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...environment } });
  let logged = "";
  child.stdout.on("data", (text) => {
    logged += String(text);
  });
  const printed = await printedBy(child);
  const [signin, token = ""] = printed;
  return {
    pid: Number(child.pid),
    origin: `http://localhost:${port}`,
    signin: signin.trim(),
    said: printed.input,
    token,
    log: () => logged,
    stop: async () => {
      const exit = once(child, "exit");
      if (child.kill("SIGTERM")) await exit;
      rmSync(data, { recursive: true, force: true });
    },
  };
};

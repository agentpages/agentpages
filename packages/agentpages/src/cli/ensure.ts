import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { attempt, because } from "./attempt.js";
import { probeServer } from "./http-mcp.js";
import type { Output } from "./log.js";
import { type Secrets, secretsAt } from "./secrets.js";
import type { BackgroundServer } from "./spawn.js";

const POLL_MS = 50;
const PROBE_TIMEOUT_MS = 2000;
const READY_TIMEOUT_MS = 30_000;
const STALE_LOCK_MS = 20_000;
const EMPTY_LOCK_MS = 2000;

export interface EnsureOptions {
  port: number;
  origin: string;
  data: string;
  maxWaitMs: number;
  startServer: (args: readonly string[]) => BackgroundServer;
  signal: AbortSignal;
}

export interface BrowserOpenOptions {
  data: string;
  origin: string;
  token: string;
  openBrowser: (url: string) => void | Promise<void>;
  stderr: Output;
}

interface ConflictDetails {
  port: number;
  data: string;
  status: number;
}

interface ExitSlot {
  value?: { code: number | null };
}

interface WaitContext {
  options: EnsureOptions;
  secrets: Secrets;
  child: BackgroundServer;
  exit: ExitSlot;
  deadline: number;
}

const errorCodeOf = (error: unknown): string | undefined =>
  typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined;

const delay = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const finish = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  });

const conflictError = ({ port, data, status }: ConflictDetails): Error => {
  if (status === 401) {
    return new Error(`Port ${port} is served by another agentpages instance whose token does not match ${join(data, "secrets.json")}. Choose another --port or --data.`);
  }
  if (status === 403) return new Error(`Port ${port} is served for another origin. Choose another --port.`);
  return new Error(`Port ${port} is already in use by another server (HTTP ${status}). Choose another with --port.`);
};

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCodeOf(error) !== "ESRCH";
  }
};

const readLockOwner = (lockPath: string): string | undefined => {
  try {
    return readFileSync(join(lockPath, "pid"), "utf8").trim();
  } catch {
    return undefined;
  }
};

const pidFromOwner = (owner: string | undefined): number | undefined => {
  if (owner === undefined) return undefined;
  const [first = ""] = owner.split(":");
  const pid = Number(first);
  return Number.isInteger(pid) && pid > 0 ? pid : undefined;
};

const removeIfOlder = (lockPath: string, limitMs: number): void => {
  try {
    if (Date.now() - statSync(lockPath).mtimeMs > limitMs) rmSync(lockPath, { recursive: true, force: true });
  } catch (error) {
    if (errorCodeOf(error) !== "ENOENT") throw error;
  }
};

const clearStaleLock = (lockPath: string): void => {
  const pid = pidFromOwner(readLockOwner(lockPath));
  if (pid !== undefined && !isAlive(pid)) {
    rmSync(lockPath, { recursive: true, force: true });
    return;
  }
  removeIfOlder(lockPath, pid === undefined ? EMPTY_LOCK_MS : STALE_LOCK_MS);
};

const readSecrets = (data: string): Secrets =>
  attempt(`The data directory ${data} cannot be used`, () => secretsAt(join(data, "secrets.json")));

const checkReady = async (options: EnsureOptions, { secrets, timeoutMs }: { secrets: Secrets; timeoutMs: number }): Promise<"ready" | "down"> => {
  try {
    const outcome = await probeServer({ origin: options.origin, token: secrets.token }, { signal: options.signal, timeoutMs });
    if (outcome.kind === "conflict") throw conflictError({ port: options.port, data: options.data, status: outcome.status });
    return outcome.kind === "ready" ? "ready" : "down";
  } catch (error) {
    if (options.signal.aborted) return "down";
    throw error;
  }
};

const probeTimeout = (deadline: number): number => Math.min(PROBE_TIMEOUT_MS, Math.max(1, deadline - Date.now()));

const probeAfterExit = async (options: EnsureOptions, [secrets, code]: [Secrets, number | null]): Promise<Secrets | undefined> => {
  if (options.signal.aborted) return undefined;
  if ((await checkReady(options, { secrets, timeoutMs: PROBE_TIMEOUT_MS })) === "ready") return secrets;
  throw new Error(`The local server exited before it was ready (code ${code ?? "unknown"}). Run agentpages --port ${options.port} --data ${options.data} to see why.`);
};

const pollChild = async (context: WaitContext): Promise<Secrets | undefined> => {
  const { options, secrets, child, exit, deadline } = context;
  if (options.signal.aborted) return undefined;
  if (Date.now() >= deadline) throw new Error(`The local server at ${options.origin} did not become ready in time.`);
  if ((await checkReady(options, { secrets, timeoutMs: probeTimeout(deadline) })) === "ready") return secrets;
  if (exit.value !== undefined) return probeAfterExit(options, [secrets, exit.value.code]);
  await Promise.race([delay(POLL_MS, options.signal), child.exited]);
  return pollChild(context);
};

const watchExit = async (exited: Promise<number | null>, slot: ExitSlot): Promise<void> => {
  slot.value = { code: await exited };
};

const waitForChild = async (context: Omit<WaitContext, "exit">): Promise<Secrets | undefined> => {
  const exit: ExitSlot = {};
  void watchExit(context.child.exited, exit);
  try {
    return await pollChild({ ...context, exit });
  } finally {
    context.child.detach();
  }
};

const startLocked = async (options: EnsureOptions, deadline: number): Promise<Secrets | undefined> => {
  const lockPath = join(options.data, "start.lock");
  const owner = `${process.pid}:${randomBytes(8).toString("hex")}`;
  try {
    writeFileSync(join(lockPath, "pid"), owner, { mode: 0o600 });
    const secrets = readSecrets(options.data);
    if (options.signal.aborted) return undefined;
    if ((await checkReady(options, { secrets, timeoutMs: probeTimeout(deadline) })) === "ready") return secrets;
    const args = ["--port", String(options.port), "--data", options.data, "--max-wait", String(options.maxWaitMs / 1000)];
    const child = options.startServer(args);
    return await waitForChild({ options, secrets, child, deadline });
  } finally {
    if (readLockOwner(lockPath) === owner) rmSync(lockPath, { recursive: true, force: true });
  }
};

const acquireAndStart = async (options: EnsureOptions, deadline: number): Promise<Secrets | undefined> => {
  if (options.signal.aborted) return undefined;
  if (Date.now() >= deadline) throw new Error(`The local server at ${options.origin} did not become ready in time.`);
  const lockPath = join(options.data, "start.lock");
  try {
    mkdirSync(lockPath, { mode: 0o700 });
  } catch (error) {
    if (errorCodeOf(error) !== "EEXIST") throw because(`The data directory ${options.data} cannot be used`, error);
    clearStaleLock(lockPath);
    await delay(POLL_MS, options.signal);
    return acquireAndStart(options, deadline);
  }
  return startLocked(options, deadline);
};

/** Ensures the local server is up and matches `secrets.json`, starting it safely under concurrent launches. */
export const ensureServer = async (options: EnsureOptions): Promise<Secrets | undefined> => {
  attempt(`The data directory ${options.data} cannot be used`, () => {
    mkdirSync(options.data, { recursive: true, mode: 0o700 });
  });
  const deadline = Date.now() + READY_TIMEOUT_MS;
  const secretsPath = join(options.data, "secrets.json");
  if (existsSync(secretsPath)) {
    const secrets = readSecrets(options.data);
    if (options.signal.aborted) return undefined;
    if ((await checkReady(options, { secrets, timeoutMs: probeTimeout(deadline) })) === "ready") return secrets;
  }
  return acquireAndStart(options, deadline);
};

const signInMark = (origin: string, token: string): string => createHash("sha256").update(`${origin}\0${token}`).digest("hex");

const readSignInMark = (data: string): string | undefined => {
  try {
    return readFileSync(join(data, "signed-in"), "utf8").trim();
  } catch {
    return undefined;
  }
};

const claimSignIn = (data: string, mark: string): boolean => {
  if (readSignInMark(data) === mark) return false;
  const lockPath = join(data, "signin.lock");
  try {
    mkdirSync(lockPath, { mode: 0o700 });
  } catch {
    removeIfOlder(lockPath, EMPTY_LOCK_MS);
    return false;
  }
  try {
    if (readSignInMark(data) === mark) return false;
    writeFileSync(join(data, "signed-in"), mark, { mode: 0o600 });
    return true;
  } finally {
    rmSync(lockPath, { recursive: true, force: true });
  }
};

const releaseSignIn = (data: string, mark: string): void => {
  if (readSignInMark(data) === mark) rmSync(join(data, "signed-in"), { force: true });
};

const launchSignIn = async (url: string, { data, mark, openBrowser, stderr }: Pick<BrowserOpenOptions, "data" | "openBrowser" | "stderr"> & { mark: string }): Promise<void> => {
  try {
    await openBrowser(url);
  } catch {
    releaseSignIn(data, mark);
    stderr.write("agentpages: Could not open the browser automatically. Run agentpages signin to get the sign-in link.\n");
  }
};

/** Opens the signed-in browser URL once per origin and token, releasing the mark if launching fails. */
export const openOnce = ({ data, origin, token, openBrowser, stderr }: BrowserOpenOptions): boolean => {
  const mark = signInMark(origin, token);
  if (!claimSignIn(data, mark)) return false;
  void launchSignIn(`${origin}/signin#${token}`, { data, mark, openBrowser, stderr });
  return true;
};

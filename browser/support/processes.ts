import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

interface Process {
  pid: number;
  parent: number;
}

const processes = (): Process[] =>
  [...execFileSync("ps", ["-axo", "pid=,ppid=,stat="], { encoding: "utf8" }).matchAll(/^ *(?<pid>\d+) +(?<parent>\d+) +[^Z\n]/gmu)].map(([, pid, parent]) => ({ pid: Number(pid), parent: Number(parent) }));

/** Every process under this one, its children first. */
export const below = (pid: number, all: Process[] = processes()): number[] => {
  const children = all.filter(({ parent }) => parent === pid).map((child) => child.pid);
  return [...children, ...children.flatMap((child) => below(child, all))];
};

/** Those of these processes that still run. */
export const alive = (pids: number[]): number[] => processes().map(({ pid }) => pid).filter((pid) => pids.includes(pid));

/**
 * Whether the operating system confines a process: under Seatbelt on macOS, and under a seccomp filter on Linux.
 *
 * https://chromium.googlesource.com/chromium/src/+/main/docs/security/process-sandboxes-by-platform.md
 */
export const isConfined = (pid: number): boolean => {
  if (process.platform === "linux") return /^Seccomp:\s+2$/mu.test(readFileSync(`/proc/${pid}/status`, "utf8"));
  const script = "import ctypes, sys; print(ctypes.CDLL('/usr/lib/libSystem.B.dylib').sandbox_check(int(sys.argv[1]), None, 0))";
  return execFileSync("python3", ["-I", "-c", script, String(pid)], { encoding: "utf8" }).trim() === "1";
};

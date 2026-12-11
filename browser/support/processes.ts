import { execFileSync } from "node:child_process";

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

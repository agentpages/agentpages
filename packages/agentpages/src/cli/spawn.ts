import { spawn } from "node:child_process";
import { homedir } from "node:os";

/** A local server started in the background. */
export interface BackgroundServer {
  /** Resolves with the exit code when the background server stops. */
  exited: Promise<number | null>;
  /** Stops keeping this process alive once the server is ready. */
  detach(): void;
}

/** Spawns the CLI entrypoint as a detached background server with ignored stdio so later exits cannot cause EPIPE. */
export const spawnServer =
  (entry: string) =>
  (args: readonly string[]): BackgroundServer => {
    const child = spawn(process.execPath, [entry, ...args], { cwd: homedir(), detached: true, stdio: "ignore", windowsHide: true });
    const exited = new Promise<number | null>((resolve) => {
      child.once("exit", (code) => {
        resolve(code);
      });
      child.once("error", () => {
        resolve(1);
      });
    });
    return {
      exited,
      detach: () => {
        child.unref();
      },
    };
  };

const browserCommandFor = (url: string): [string, string[]] => {
  if (process.platform === "darwin") return ["open", [url]];
  if (process.platform === "win32") return ["cmd", ["/c", "start", "", url]];
  return ["xdg-open", [url]];
};

/** Opens a URL in the default browser without keeping the caller alive, rejecting if launching fails. */
export const openSystemBrowser = (url: string): Promise<void> => {
  const [command, args] = browserCommandFor(url);
  const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  return new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Browser opener exited with code ${code ?? "unknown"}`));
    });
  });
};

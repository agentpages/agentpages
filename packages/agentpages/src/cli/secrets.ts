import { randomBytes } from "node:crypto";
import { existsSync, linkSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import * as v from "valibot";
import { MIN_LENGTH, type TokenUser } from "../auth/secrets.js";

/** What the command keeps of its user and of itself. */
export interface Secrets extends TokenUser {
  /** The `key` of `open`. */
  key: string;
}

const StrongSchema = v.pipe(v.string(), v.minLength(MIN_LENGTH));

const SecretsSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.object({ subject: v.string(), name: v.string(), token: StrongSchema, key: StrongSchema }),
);

const random = (bytes: number): string => randomBytes(bytes).toString("base64url");

const newSecrets = (): Secrets => ({ subject: random(32), name: userInfo().username, token: random(32), key: random(48) });

const isEacces = (error: unknown): boolean => typeof error === "object" && error !== null && "code" in error && error.code === "EACCES";

const parsed = (path: string): Secrets => {
  const text = readFileSync(path, "utf8");
  try {
    return v.parse(SecretsSchema, text);
  } catch {
    throw new Error(`${path} does not hold the secrets of agentpages. Repair it, or move it away to start as a new user.`);
  }
};

const handleCreateError = (path: string, { content, error }: { content: string; error: unknown }): void => {
  if (existsSync(path)) return;
  if (isEacces(error)) writeFileSync(path, content, { flag: "wx", mode: 0o600 });
  else throw error;
};

/** The secrets in the file, which is made atomically the first time. It throws when the file holds none. */
export const secretsAt = (path: string): Secrets => {
  if (existsSync(path)) return parsed(path);
  const content = JSON.stringify(newSecrets());
  const tmp = `${path}.${process.pid}.${random(8)}.tmp`;
  try {
    writeFileSync(tmp, content, { flag: "wx", mode: 0o600 });
    linkSync(tmp, path);
  } catch (error) {
    handleCreateError(path, { content, error });
  } finally {
    rmSync(tmp, { force: true });
  }
  return parsed(path);
};

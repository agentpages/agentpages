import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import * as v from "valibot";
import { checked, type Secrets } from "../auth/secrets.js";

const SecretsSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.object({ subject: v.string(), name: v.string(), token: v.string(), key: v.string() }),
);

const random = (bytes: number): string => randomBytes(bytes).toString("base64url");

const newSecrets = (): Secrets => ({ subject: random(32), name: userInfo().username, token: random(32), key: random(48) });

const parsed = (path: string): Secrets => {
  const text = readFileSync(path, "utf8");
  try {
    return checked(v.parse(SecretsSchema, text));
  } catch {
    throw new Error(`${path} does not hold the secrets of agentpages. Repair it, or move it away to start as a new user.`);
  }
};

/** The secrets in the file, which is made the first time. It throws when the file holds none. */
export const secretsAt = (path: string): Secrets => {
  try {
    writeFileSync(path, JSON.stringify(newSecrets()), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (!existsSync(path)) throw error;
  }
  return parsed(path);
};

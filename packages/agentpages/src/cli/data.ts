import { openSqliteStorage, type SqliteStorage } from "@agentpages/sqlite";
import type { Clock } from "@agentpages/storage";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Secrets } from "../auth/secrets.js";
import { attempt } from "./attempt.js";
import { secretsAt } from "./secrets.js";

export interface Data {
  secrets: Secrets;
  storage: SqliteStorage;
}

/** Opens what the directory keeps, and makes what it does not have yet. */
export const openData = (folder: string, clock: Clock): Data =>
  attempt(`The data directory ${folder} cannot be used`, () => {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    return {
      secrets: secretsAt(join(folder, "secrets.json")),
      storage: openSqliteStorage({ path: join(folder, "pages.sqlite"), clock, leaseMs: 30_000, retryMs: 50 }),
    };
  });

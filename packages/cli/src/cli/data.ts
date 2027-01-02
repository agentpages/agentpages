import { openSqliteStorage, type SqliteStorage } from "@agentpages/sqlite";
import { createMemoryWake } from "@agentpages/server";
import type { Clock, Wake } from "@agentpages/storage";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { attempt } from "./attempt.js";
import { type Secrets, secretsAt } from "./secrets.js";

export interface Data {
  secrets: Secrets;
  storage: SqliteStorage;
  wake: Wake;
}

/** Opens what the directory keeps, and makes what it does not have yet. */
export const openData = (folder: string, clock: Clock): Data =>
  attempt(`The data directory ${folder} cannot be used`, () => {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const secrets = secretsAt(join(folder, "secrets.json"));
    const storage = openSqliteStorage({ path: join(folder, "pages.sqlite"), clock, leaseMs: 30_000, retryMs: 50 });
    return { secrets, storage, wake: storage.across(createMemoryWake(), { everyMs: 100 }) };
  });

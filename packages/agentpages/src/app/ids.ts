import type { Ids } from "@agentpages/server";
import { randomBytes, randomUUID } from "node:crypto";

const SECRET_BYTES = 32;

export const IDS: Ids = { id: () => randomUUID(), secret: () => randomBytes(SECRET_BYTES).toString("base64url") };

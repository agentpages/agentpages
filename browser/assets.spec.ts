import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { test } from "./support/test.ts";

test("[CMD-16] the browser code that the command serves has an address in its package", async ({ command, request }) => {
  const served = await request.get(`${command.origin}/assets/shell.js`);

  await expect(served.text()).resolves.toBe(readFileSync(new URL(import.meta.resolve("@agentpages/cli/assets/shell.js")), "utf8"));
});

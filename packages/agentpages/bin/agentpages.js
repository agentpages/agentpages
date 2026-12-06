#!/usr/bin/env node
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const needed = require("../package.json").engines.node.replace(">=", "");

const isOld = process.versions.node.localeCompare(needed, "en", { numeric: true }) < 0;

const start = async () => {
  const { run } = require("../dist/index.js");
  process.exitCode = await run(process, new URL("../dist/assets/", import.meta.url));
};

if (isOld) {
  console.error(`agentpages: it needs Node ${needed} or later, and this is Node ${process.versions.node}.`);
  process.exitCode = 1;
} else {
  await start();
}

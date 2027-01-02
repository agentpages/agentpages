#!/usr/bin/env node
import { startChromium } from "@agentpages/renderer/chromium";
import { run } from "../dist/index.js";

process.umask(0o077);
process.exitCode = await run(process, {
  assets: new URL("../dist/assets/", import.meta.url),
  startBrowser: startChromium,
  entry: import.meta.filename,
});

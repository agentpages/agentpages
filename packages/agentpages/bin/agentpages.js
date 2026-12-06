#!/usr/bin/env node
import { run } from "../dist/index.js";

process.umask(0o077);
process.exitCode = await run(process, new URL("../dist/assets/", import.meta.url));

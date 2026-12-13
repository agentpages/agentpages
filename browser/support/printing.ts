import { createRenderer, type RenderProcess } from "@agentpages/renderer";
import { startChromium } from "@agentpages/renderer/chromium";
import { printed } from "@agentpages/server";
import { type CliProcess, run } from "agentpages";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Deployment } from "../../tests/support/agent.ts";
import { freePort } from "../../tests/support/sockets.ts";
import { photographerOn } from "./render.ts";

type Made = Awaited<ReturnType<typeof printed>>;
type Asked = Parameters<typeof printed>[1]["print"];

/** The command in this process, and files of its pages. */
export interface Press extends Deployment {
  fileOf: (pageId: string, print: Asked) => Promise<Made>;
  stop: () => Promise<void>;
}

const ASSETS = new URL("../../packages/agentpages/dist/assets/", import.meta.url);

const LIMITS = { maxWidth: 1568, maxHeight: 1568, settleTimeoutMs: 10_000 };

/** A browser that notes where each page is that it opens. */
const noting = (origin: string, addresses: string[]): RenderProcess => {
  const child = startChromium(origin);
  const send = child.send.bind(child);
  child.send = (task) => {
    addresses.push(task.address);
    return send(task);
  };
  return child;
};

/** Starts the command. A file is made of the address that the last render had, as no tool makes one yet. */
export const startPress = async (name: string): Promise<Press> => {
  const [port, data, addresses] = [await freePort(), mkdtempSync(join(tmpdir(), `agentpages-press-${name}-`)), new Array<string>()];
  const signals = new Map<string, () => void>();
  const origin = `http://localhost:${port}`;
  const started = { exit: Promise.resolve(0) };
  const token = await new Promise<string>((resolve) => {
    const stderr = { write: (said: string) => { resolve(String(said.split("/signin#")[1]).trim()); } };
    const cli: CliProcess = { versions: process.versions, argv: ["node", "agentpages", "--port", String(port), "--data", data], stdout: { write: () => true }, stderr, once: (signal, stop) => signals.set(signal, stop) };
    started.exit = run(cli, { assets: ASSETS, startBrowser: () => noting(origin, addresses) });
  });
  const deployment = { origin, token };
  return {
    ...deployment,
    fileOf: async (pageId, print) => {
      await (await photographerOn(deployment)).render(pageId);
      const address = String(addresses.at(-1));
      const renderer = createRenderer({ limits: LIMITS, address: () => address, start: () => startChromium(origin) });
      return printed(renderer, { page: { pageId, url: address, version: 1 }, print });
    },
    stop: async () => {
      signals.get("SIGTERM")?.();
      await started.exit;
      rmSync(data, { recursive: true, force: true });
    },
  };
};

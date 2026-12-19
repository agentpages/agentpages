import { expect, test as base } from "@playwright/test";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { inTurn } from "../tests/support/turns.ts";
import { agentOn } from "./support/agent.ts";
import { type Command, startCommand } from "./support/command.ts";
import { alive, below, confinedOf, processes } from "./support/processes.ts";
import { type Photographer, photographerOn, sizeOf } from "./support/render.ts";

interface Fixtures {
  command: Command;
  photographer: Photographer;
}

/** A test with a command of its own, and an agent that looks at its pages. */
const test = base.extend<Fixtures>({
  command: async ({ browserName }, use) => {
    const command = await startCommand(`render-${browserName}`);
    await use(command);
    await command.stop();
  },
  photographer: async ({ command }, use) => {
    await use(await photographerOn(command));
  },
});

test.setTimeout(90_000);

const TALL = `<style>body { margin: 0; height: 3000px }</style><script>addEventListener("scroll", () => console.error("scrolled to " + scrollY))</script>`;

test("[RENDER-1] [RENDER-6] an agent gets a PNG of the window it asked for, of the part of the page it asked for", async ({ photographer }) => {
  const pageId = await photographer.publish(TALL);
  const [top, below500, plain] = [
    await photographer.render(pageId, { viewport: { width: 320, height: 200 } }),
    await photographer.render(pageId, { viewport: { width: 320, height: 200 }, y: 500 }),
    await photographer.render(pageId),
  ];

  expect([top, below500, plain].map(({ png }) => sizeOf(png))).toEqual([[320, 200], [320, 200], [1280, 800]]);
  expect(top.result).toMatchObject({ version: 1, settled: true, page: { width: 320, height: 3000 }, diagnostics: [], diagnosticsTruncated: false });
  expect(below500.said).toEqual(["scrolled to 500"]);
});

const SEES = `<script>
  const media = (query) => matchMedia(query).matches;
  console.error([new Date(0).getTimezoneOffset(), navigator.language, devicePixelRatio, innerWidth, innerHeight, media("(prefers-reduced-motion)"), media("(prefers-color-scheme: dark)")].join(" "));
</script>`;

test("[RENDER-10] every render is the same: its scale, its time zone, its language and its motion", async ({ photographer }) => {
  const pageId = await photographer.publish(SEES);
  const [light, dark] = [await photographer.render(pageId), await photographer.render(pageId, { theme: "dark" })];

  expect([light.said, dark.said]).toEqual([["0 en-US 1 1280 800 true false"], ["0 en-US 1 1280 800 true true"]]);
});

/** A page that gives a box the focus after this long. A picture is taken after a second at the earliest. */
const focusing = (afterMs: number): string =>
  `<style>input { font-size: 100px }</style><input><script>setTimeout(() => document.querySelector("input").focus(), ${afterMs})</script>`;

test("[RENDER-10] a caret is the same in every picture, whenever its box got the focus", async ({ photographer }) => {
  const pages = await Promise.all([0, 300, 600].map((afterMs) => photographer.publish(focusing(afterMs))));
  const pictures = await inTurn(pages, (pageId) => photographer.render(pageId));

  expect(new Set(pictures.map(({ png }) => png.toString("base64"))).size).toBe(1);
});

const BROKEN = `
  <script src="https://cdn.test/a.js"></script>
  <img src="https://cdn.test/a.png">
  <script>
    fetch("https://api.test/").catch(() => {});
    fetch("/missing");
    console.error("wrote", 7);
    Promise.reject(new TypeError("rejected"));
    setTimeout(() => { throw new Error("thrown"); });
  </script>`;

test("[RENDER-13] [RENDER-14] [RENDER-19] what goes wrong in a page reaches the agent, under the policy of a host", async ({ photographer }) => {
  const { result, said, failed } = await photographer.render(await photographer.publish(BROKEN));
  const blocked = failed.filter(({ reason }) => reason === "csp").map(({ url }) => url);

  expect(result?.settled).toBe(true);
  expect(said.toSorted()).toEqual(["Error: thrown", "TypeError: rejected", "wrote 7"]);
  expect(blocked.toSorted()).toEqual(["https://api.test/", "https://cdn.test/a.js", "https://cdn.test/a.png"]);
  expect(failed.filter(({ reason }) => reason !== "csp")).toEqual([{ kind: "request-failed", url: expect.stringContaining("/missing"), reason: "http", status: 404 }]);
});

const CAGED = `<script>
  const tried = (attempt) => { try { return attempt(); } catch (error) { return error.name; } };
  console.error([tried(() => open("about:blank")), tried(() => parent.document), tried(() => parent.location.href), tried(() => document.referrer)].join(" | "));
</script>`;

test("[RENDER-19] [RENDER-21] a page in a render is in the sandbox of a host, and learns nothing of what is around it", async ({ photographer }) => {
  const { said } = await photographer.render(await photographer.publish(CAGED));

  expect(said).toEqual([" | SecurityError | SecurityError | "]);
});

/** An address of this computer that is not a loopback one. */
const LAN = Object.values(networkInterfaces())
  .flat()
  .find((one) => one?.family === "IPv4" && !one.internal)?.address;

interface Heard {
  port: number;
  connections: () => number;
  datagrams: () => number;
  close: () => void;
}

/** Listens on every address of this computer, over TCP and over UDP at one port. */
const listening = async (): Promise<Heard> => {
  const heard = { connections: 0, datagrams: 0 };
  const server = createServer((socket) => {
    heard.connections += 1;
    socket.destroy();
  }).listen(0, "0.0.0.0");
  await once(server, "listening");
  const address = server.address();
  const port = typeof address === "string" ? 0 : Number(address?.port);
  const udp = createSocket("udp4", () => {
    heard.datagrams += 1;
  }).bind(port, "0.0.0.0");
  await once(udp, "listening");
  return {
    port,
    connections: () => heard.connections,
    datagrams: () => heard.datagrams,
    close: () => {
      server.close();
      udp.close();
    },
  };
};

const reaching = (here: string): string => `
  <link rel="preconnect" href="http://${here}"><link rel="dns-prefetch" href="http://${here}">
  <img src="http://${here}/image"><script src="http://${here}/script"></script>
  <link rel="stylesheet" href="http://${here}/style"><iframe src="http://${here}/frame"></iframe>
  <script>
    fetch("http://${here}/fetch").catch(() => {});
    fetch("http://169.254.169.254/latest/meta-data/").catch(() => {});
    new WebSocket("ws://${here}/socket");
    const peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:${here}" }, { urls: ["turn:${here}?transport=udp", "turn:${here}?transport=tcp"], username: "a", credential: "b" }] });
    peer.createDataChannel("a");
    peer.createOffer().then((offer) => peer.setLocalDescription(offer));
  </script>`;

["127.0.0.1", LAN].forEach((address) => {
  test(`[RENDER-22] a page whose policy lets it reach ${address === LAN ? "this computer on its network" : "this computer"} does so in a browser and not in a render`, async ({ photographer, page }) => {
    test.skip(address === undefined, "This computer is on no network.");
    const { port, connections, datagrams, close } = await listening();
    const here = `${address}:${port}`;
    const csp = { resourceDomains: [`http://${here}`], frameDomains: [`http://${here}`], connectDomains: [`http://${here}`, `ws://${here}`, "http://169.254.169.254"] };
    const { failed, result } = await photographer.render(await photographer.publish(reaching(here), csp));
    const inRender = [connections(), datagrams()];
    await page.setContent(reaching(here));
    await expect.poll(connections).toBeGreaterThan(0);
    await expect.poll(datagrams).toBeGreaterThan(0);
    close();

    expect(inRender).toEqual([0, 0]);
    expect(result?.settled).toBe(true);
    expect(new Set(failed.map(({ reason }) => reason))).toEqual(new Set(["network"]));
    expect(failed.map(({ url }) => url)).toEqual(expect.arrayContaining([...["image", "script", "style", "fetch", "frame"].map((path) => `http://${here}/${path}`), "http://169.254.169.254/latest/meta-data/"]));
  });
});

const REMEMBERS = `<script>
  const found = [localStorage.length, document.cookie, sessionStorage.length];
  localStorage.setItem("a", "1"); sessionStorage.setItem("a", "1"); document.cookie = "a=1";
  indexedDB.databases().then((all) => { console.error([...found, all.length].join("|")); indexedDB.open("a"); });
</script>`;

test("[RENDER-23] a render finds nothing that another left", async ({ photographer }) => {
  const pageId = await photographer.publish(REMEMBERS);
  const [first, second] = [await photographer.render(pageId), await photographer.render(pageId)];

  expect([first.said, second.said]).toEqual([["0||0|0"], ["0||0|0"]]);
});

test("[RENDER-12] a page that never stops asking is shown after 10 seconds, and is not settled", async ({ photographer }) => {
  const pageId = await photographer.publish("<h1>Busy</h1><script>setInterval(() => fetch(\"/\" + Math.random()), 100)</script>");
  const { result, png } = await photographer.render(pageId);

  expect(result).toMatchObject({ settled: false, diagnosticsTruncated: true });
  expect(sizeOf(png)).toEqual([1280, 800]);
});

test("[RENDER-19] a document of an agent is drawn with its content", async ({ photographer, command }) => {
  const agent = await agentOn(command);
  const [empty, written] = [await agent.publish(), await agent.publish({ a1: "First", a2: "Second" })];
  const [before, after] = [await photographer.render(empty.pageId), await photographer.render(written.pageId)];

  expect([before.result, after.result]).toMatchObject([{ settled: true, seq: 0, diagnostics: [] }, { settled: true, seq: 2, diagnostics: [] }]);
  expect(after.png.equals(before.png)).toBe(false);
});

[
  { what: "hangs", html: "<script>setTimeout(() => { for (;;); }, 100)</script>" },
  { what: "fills the memory", html: "<script>const all = []; for (;;) all.push(new Array(1e7).fill(1));</script>" },
  { what: "fills memory outside its heap", html: '<script>const all = []; setInterval(() => { all.push(crypto.getRandomValues(new Uint8Array(65536)).buffer, new Uint8Array(1e8).fill(all.length % 255 + 1)); fetch("/" + all.length); }, 20)</script>' },
  { what: "writes half a gigabyte to the console", html: '<script>console.error("x".repeat(2 ** 29 - 100))</script>' },
].forEach(({ what, html }) => {
  test(`[RENDER-17] a page that ${what} is beyond the limit, and stops neither the server nor the next render`, async ({ photographer, command }) => {
    const [bad, good] = [await photographer.publish(html), await photographer.publish("<h1>Good</h1>")];
    const { error } = await photographer.render(bad);
    const after = await photographer.render(good);

    expect(error).toBe("LimitExceeded");
    expect(after.result?.settled).toBe(true);
    await expect.poll(() => alive(below(command.pid))).toEqual([]);
  });
});

/** Every process of a render that goes on until its deadline, once the page is open in its browser. */
const rendering = async (command: Command, photographer: Photographer): Promise<{ pids: number[]; outcome: Promise<unknown> }> => {
  const pageId = await photographer.publish("<script>setInterval(() => fetch(\"/\" + Math.random()), 100)</script>");
  const outcome = photographer.render(pageId).then(({ error }) => error, String);
  await expect.poll(command.log).toContain('"route":"frame","status":200');
  return { pids: below(command.pid), outcome };
};

test("[RENDERER-2] a server that is killed takes the render that runs and its browser with it", async ({ photographer, command }) => {
  const { pids } = await rendering(command, photographer);
  process.kill(command.pid, "SIGKILL");

  await expect.poll(() => alive(pids)).toEqual([]);
});

test("[RENDERER-2] a server that is stopped takes the render that runs and its browser with it", async ({ photographer, command }) => {
  const { pids } = await rendering(command, photographer);
  await command.stop();

  expect(alive([command.pid])).toEqual([]);
  await expect.poll(() => alive(pids)).toEqual([]);
});

test("[RENDERER-2] the process of a render that is killed takes its browser with it, and leaves the server working", async ({ photographer, command }) => {
  const { pids, outcome } = await rendering(command, photographer);
  process.kill(Number(pids[0]), "SIGKILL");

  await expect.poll(() => alive(pids)).toEqual([]);
  expect(await outcome).toBe("LimitExceeded");
  expect((await photographer.render(await photographer.publish("<h1>Good</h1>"))).result?.settled).toBe(true);
});

test("[RENDER-19] the processes that run a page are in the sandbox of Chromium, as they are not in a browser without one", async ({ photographer, command, page }) => {
  await page.goto("about:blank");
  await rendering(command, photographer);
  const all = processes();
  const ofCommand = below(command.pid, all);
  const confined = confinedOf(below(process.pid, all));

  expect(confined.filter((pid) => ofCommand.includes(pid))).not.toEqual([]);
  expect(confined.filter((pid) => !ofCommand.includes(pid))).toEqual([]);
});

test("[RENDER-23] a page in a render starts no service worker", async ({ photographer }) => {
  const registers = "<script>navigator.serviceWorker.register('/worker.js').then((worker) => console.error(String(worker)), (error) => console.error('tried: ' + error.name))</script>";
  const { said } = await photographer.render(await photographer.publish(registers));

  expect(said).toEqual(["undefined"]);
});

test("[RENDER-3] a computer whose folder for temporary files cannot be used has a server, without pictures, that says why", async () => {
  const command = await startCommand("no-folder", { TMPDIR: "/no/such/folder", TEMP: "/no/such/folder" });
  await command.stop();

  expect(command.said).toMatch(/Pictures: off\. The browser does not start: Error: ENOENT.*\/no\/such\/folder/u);
  expect(command.log()).toContain('"source":"browser","cause":"Error: ENOENT');
});

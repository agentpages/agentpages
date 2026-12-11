import { expect, test as base } from "@playwright/test";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { createServer } from "node:net";
import { agentOn } from "./support/agent.ts";
import { type Command, startCommand } from "./support/command.ts";
import { alive, below } from "./support/processes.ts";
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

const listening = async (): Promise<{ port: number; heard: () => number; close: () => void }> => {
  let count = 0;
  const server = createServer((socket) => {
    count += 1;
    socket.destroy();
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const port = typeof address === "string" ? 0 : Number(address?.port);
  const datagrams = createSocket("udp4", () => {
    count += 1;
  }).bind(port, "127.0.0.1");
  await once(datagrams, "listening");
  return {
    port,
    heard: () => count,
    close: () => {
      server.close();
      datagrams.close();
    },
  };
};

const reaching = (port: number): string => `
  <link rel="preconnect" href="http://127.0.0.1:${port}"><link rel="dns-prefetch" href="http://127.0.0.1:${port}">
  <img src="http://127.0.0.1:${port}/image"><script src="http://127.0.0.1:${port}/script"></script>
  <link rel="stylesheet" href="http://127.0.0.1:${port}/style"><iframe src="http://127.0.0.1:${port}/frame"></iframe>
  <script>
    fetch("http://127.0.0.1:${port}/fetch").catch(() => {});
    fetch("http://169.254.169.254/latest/meta-data/").catch(() => {});
    new WebSocket("ws://127.0.0.1:${port}/socket");
    const peer = new RTCPeerConnection({ iceServers: [{ urls: ["stun:127.0.0.1:${port}", "stun:127.0.0.1:${port}?transport=tcp"] }, { urls: ["turn:127.0.0.1:${port}?transport=udp", "turn:127.0.0.1:${port}?transport=tcp"], username: "a", credential: "b" }] });
    peer.createDataChannel("a");
    peer.createOffer().then((offer) => peer.setLocalDescription(offer));
  </script>`;

test("[RENDER-22] a page whose policy lets it reach this computer reaches it in a browser and not in a render", async ({ photographer, page }) => {
  const { port, heard, close } = await listening();
  const here = `http://127.0.0.1:${port}`;
  const csp = { resourceDomains: [here], frameDomains: [here], connectDomains: [here, `ws://127.0.0.1:${port}`, "http://169.254.169.254"] };
  const { failed, result } = await photographer.render(await photographer.publish(reaching(port), csp));
  const inRender = heard();
  await page.setContent(reaching(port));
  await expect.poll(heard).toBeGreaterThan(0);
  close();

  expect(inRender).toBe(0);
  expect(result?.settled).toBe(true);
  expect(new Set(failed.map(({ reason }) => reason))).toEqual(new Set(["network"]));
  expect(failed.map(({ url }) => url)).toEqual(expect.arrayContaining([...["image", "script", "style", "fetch", "frame"].map((path) => `${here}/${path}`), "http://169.254.169.254/latest/meta-data/"]));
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

test("a server that is killed takes the render that runs and its browser with it", async ({ photographer, command }) => {
  const { pids } = await rendering(command, photographer);
  process.kill(command.pid, "SIGKILL");

  await expect.poll(() => alive(pids)).toEqual([]);
});

test("a server that is stopped takes the render that runs and its browser with it", async ({ photographer, command }) => {
  const { pids } = await rendering(command, photographer);
  await command.stop();

  expect(alive([command.pid])).toEqual([]);
  await expect.poll(() => alive(pids)).toEqual([]);
});

test("the process of a render that is killed takes its browser with it, and leaves the server working", async ({ photographer, command }) => {
  const { pids, outcome } = await rendering(command, photographer);
  process.kill(Number(pids[0]), "SIGKILL");

  await expect.poll(() => alive(pids)).toEqual([]);
  expect(await outcome).toBe("LimitExceeded");
  expect((await photographer.render(await photographer.publish("<h1>Good</h1>"))).result?.settled).toBe(true);
});

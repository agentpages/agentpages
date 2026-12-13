import { once } from "node:events";
import type { ServerResponse } from "node:http";
import { expect, test } from "vitest";
import { fetched, proxied, tunneled } from "./support/proxy.ts";

const PUBLIC = "93.184.216.34";

/** Both ends of every range a page may not reach. */
const REFUSED = [
  ["0.0.0.0", "0.255.255.255"],
  ["10.0.0.0", "10.255.255.255"],
  ["100.64.0.0", "100.127.255.255"],
  ["127.0.0.0", "127.255.255.255"],
  ["169.254.0.0", "169.254.255.255"],
  ["172.16.0.0", "172.31.255.255"],
  ["192.0.0.0", "192.0.0.255"],
  ["192.0.2.0", "192.0.2.255"],
  ["192.88.99.0", "192.88.99.255"],
  ["192.168.0.0", "192.168.255.255"],
  ["198.18.0.0", "198.19.255.255"],
  ["198.51.100.0", "198.51.100.255"],
  ["203.0.113.0", "203.0.113.255"],
  ["224.0.0.0", "255.255.255.255"],
  ["2001::", "2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["2001:db8::", "2001:db8:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["2002::", "2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["3fff::", "3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["::", "1fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["4000::", "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["::1", "::ffff:127.0.0.1"],
  ["::ffff:93.184.216.34", "64:ff9b::7f00:1"],
  ["fc00::1", "fdff::1"],
  ["fe80::1", "ff02::1"],
  ["not an address", ""],
].flat();

/** The last address before each range, and the first one after it. */
const REACHED = [
  ["1.0.0.0", "9.255.255.255"],
  ["11.0.0.0", "100.63.255.255"],
  ["100.128.0.0", "126.255.255.255"],
  ["128.0.0.0", "169.253.255.255"],
  ["169.255.0.0", "172.15.255.255"],
  ["172.32.0.0", "191.255.255.255"],
  ["192.0.1.0", "192.0.1.255"],
  ["192.0.3.0", "192.88.98.255"],
  ["192.88.100.0", "192.167.255.255"],
  ["192.169.0.0", "198.17.255.255"],
  ["198.20.0.0", "198.51.99.255"],
  ["198.51.101.0", "203.0.112.255"],
  ["203.0.114.0", "223.255.255.255"],
  ["2000::", "2000:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["2001:200::", "2001:db7:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["2001:db9::", "2001:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["2003::", "3ffe:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["3fff:1000::", "3fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
].flat();

test.each(REFUSED)("[RENDER-22] a name whose address is %s is refused, plain or through a tunnel", async (address) => {
  const proxy = await proxied({ lookup: () => address });
  const got = [await fetched(proxy, ["http://site.test/"]), (await tunneled(proxy, "site.test:443")).outcome];

  expect(got).toStrictEqual(["refused", "refused"]);
  expect(proxy.dialed).toStrictEqual([]);
});

test.each(REACHED)("[RENDER-22] a name whose address is %s is reached, at that address", async (address) => {
  const proxy = await proxied({ lookup: () => address });

  expect(await fetched(proxy, ["http://site.test/"])).toMatchObject({ status: 200, text: "reached" });
  expect(proxy.dialed).toStrictEqual([`${address} 80`]);
});

test("[RENDER-22] an address of this computer is refused, also when it is a public one", async () => {
  const proxy = await proxied({ lookup: () => PUBLIC, own: ["127.0.0.1", PUBLIC] });

  expect(await fetched(proxy, ["http://site.test/"])).toBe("refused");
  expect(proxy.dialed).toStrictEqual([]);
});

test("[RENDER-22] an address a page writes out itself is checked like a name", async () => {
  const proxy = await proxied();
  const refused = ["http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data/", "http://0x7f000001/"];
  const got = [await fetched(proxy, [`http://${PUBLIC}:8080/`]), await fetched(proxy, ["http://[2606:4700::1]/"])];

  expect(await Promise.all(refused.map((url) => fetched(proxy, [url])))).toStrictEqual(refused.map(() => "refused"));
  expect(await Promise.all(["127.0.0.1:22", "[::1]:443"].map(async (target) => (await tunneled(proxy, target)).outcome))).toStrictEqual(["refused", "refused"]);
  expect(got).toMatchObject([{ status: 200 }, { status: 200 }]);
  expect(proxy.dialed).toStrictEqual([`${PUBLIC} 8080`, "2606:4700::1 80"]);
});

test("[RENDER-22] a name that answers with another address the next time is checked again, and dialed as it was checked", async () => {
  const answers = [PUBLIC, "127.0.0.1", PUBLIC];
  const proxy = await proxied({ lookup: () => String(answers.shift()) });
  const got = [await fetched(proxy, ["http://rebind.test/"]), await fetched(proxy, ["http://rebind.test/"]), await fetched(proxy, ["http://rebind.test/"])];

  expect(got).toMatchObject([{ status: 200 }, "refused", { status: 200 }]);
  expect(proxy.dialed).toStrictEqual([`${PUBLIC} 80`, `${PUBLIC} 80`]);
  expect(proxy.asked).toStrictEqual(["rebind.test", "rebind.test", "rebind.test"]);
});

test("[RENDER-22] a redirect to a refused address is handed to the browser, whose next request is refused", async () => {
  const proxy = await proxied({ lookup: (name) => name.replace("site.test", PUBLIC), answer: (_, outgoing) => { outgoing.writeHead(302, { location: "http://127.0.0.1:5432/" }).end(); } });
  const first = await fetched(proxy, ["http://site.test/"]);

  expect(first).toMatchObject({ status: 302, headers: { location: "http://127.0.0.1:5432/" } });
  expect(await fetched(proxy, ["http://127.0.0.1:5432/"])).toBe("refused");
});

test("[RENDER-22] the origin of the deployment and those of its pages are reached where its own name leads, this computer included", async () => {
  const proxy = await proxied({ lookup: (name) => name.replace(/^localhost$/u, "127.0.0.1") });
  const urls = ["http://localhost:4747/render", "http://page.localhost:4747/frame"];
  const got = await Promise.all(urls.map((url) => fetched(proxy, [url])));

  expect(got).toMatchObject([{ status: 200 }, { status: 200 }]);
  expect([proxy.dialed, proxy.asked]).toStrictEqual([["127.0.0.1 4747", "127.0.0.1 4747"], ["localhost", "localhost"]]);
});

const MACHINE = "203.0.114.7";

test.each([
  ["https://pages.example", "443"],
  ["https://pages.example:8443", "8443"],
])("[RENDER-22] the pages of %s are reached through a tunnel, when its name leads to this computer", async (deployment, port) => {
  const proxy = await proxied({ deployment, own: [MACHINE], lookup: (name) => name.replace(/^pages\.example$/u, MACHINE) });
  const outcomes = [await tunneled(proxy, `abc.pages.example:${port}`), await tunneled(proxy, `pages.example:${port}`)].map(({ outcome }) => outcome);

  expect(outcomes).toStrictEqual(["200", "200"]);
  expect(proxy.dialed).toStrictEqual([`${MACHINE} ${port}`, `${MACHINE} ${port}`]);
});

test("[RENDER-22] a host behind the proxy of a deployment opens nothing else on this computer", async () => {
  const proxy = await proxied({ deployment: "https://pages.example", own: [MACHINE], lookup: () => MACHINE });
  const tunnels = ["pages.example:80", "pages.example:22", "abc.pages.example:5432", "other.example:443", "notpages.example:443"];

  expect(await Promise.all(tunnels.map(async (target) => (await tunneled(proxy, target)).outcome))).toStrictEqual(tunnels.map(() => "refused"));
  expect(await fetched(proxy, ["http://pages.example/"])).toBe("refused");
  expect(proxy.dialed).toStrictEqual([]);
});

test("[RENDER-22] a deployment at the port of its scheme is reached there", async () => {
  const proxy = await proxied({ deployment: "http://localhost", lookup: () => "127.0.0.1" });

  expect(await fetched(proxy, ["http://page.localhost/frame"])).toMatchObject({ status: 200 });
  expect(proxy.dialed).toStrictEqual(["127.0.0.1 80"]);
});

test.each(["http://localhost/", "http://localhost:4748/", "http://notlocalhost:4747/", "http://localhost.evil.test:4747/", "http://localhost.:4747/", "http://127.0.0.1:4747/", "/", "/etc/passwd", "http://"])(
  "[RENDER-22] %s is not a URL of the deployment, or none at all",
  async (url) => {
    const proxy = await proxied({ lookup: () => "127.0.0.1" });

    expect(await fetched(proxy, [url])).toBe("refused");
    expect(proxy.dialed).toStrictEqual([]);
  },
);

test("[RENDERER-4] a request is passed on as it came, and so is its answer", async () => {
  const seen: unknown[] = [];
  const proxy = await proxied({
    lookup: () => PUBLIC,
    answer: (incoming, outgoing) => {
      seen.push([incoming.method, incoming.url, incoming.headers]);
      outgoing.writeHead(404, { "x-seen": "yes", "set-cookie": ["a=1", "b=2"] });
      incoming.pipe(outgoing);
    },
  });
  const got = await fetched(proxy, ["http://site.test:81/a/b?c=d", "POST", "body"]);

  expect(got).toMatchObject({ status: 404, headers: { "x-seen": "yes", "set-cookie": ["a=1", "b=2"] }, text: "body" });
  expect(seen).toMatchObject([["POST", "/a/b?c=d", { host: "site.test:81", connection: "close" }]]);
  expect(JSON.stringify(seen)).not.toContain("proxy-connection");
  expect(proxy.dialed).toStrictEqual([`${PUBLIC} 81`]);
});

test("[RENDERER-4] each request has a connection of its own, so that none is answered by the host of another", async () => {
  const proxy = await proxied({ lookup: (name) => name.replace("a.test", PUBLIC).replace("b.test", "1.1.1.1") });
  await fetched(proxy, ["http://a.test/"]);
  await fetched(proxy, ["http://b.test/"]);
  await fetched(proxy, ["http://a.test/"]);

  expect(proxy.dialed).toStrictEqual([`${PUBLIC} 80`, "1.1.1.1 80", `${PUBLIC} 80`]);
});

test("[RENDERER-4] a host that goes away without an answer, or in the middle of one, leaves the proxy working", async () => {
  const fates: ((outgoing: ServerResponse) => unknown)[] = [
    (outgoing): unknown => outgoing.destroy(),
    (outgoing): unknown => outgoing.writeHead(200, { "content-length": 100 }).write("half", () => { outgoing.destroy(); }),
    (outgoing): unknown => outgoing.end("whole"),
  ];
  const proxy = await proxied({ lookup: () => PUBLIC, answer: (_, outgoing) => { fates.shift()?.(outgoing); } });
  const got = [await fetched(proxy, ["http://site.test/"]), await fetched(proxy, ["http://site.test/"]), await fetched(proxy, ["http://site.test/"])];

  expect(got).toMatchObject(["refused", "refused", { text: "whole" }]);
});

test("[RENDERER-4] a tunnel passes on what either side says, and ends when one side does", async () => {
  const proxy = await proxied({ lookup: () => PUBLIC, answer: (incoming, outgoing) => { outgoing.end(`answer to ${incoming.url}`); } });
  const { socket } = await tunneled(proxy, "site.test:443");
  const heard: string[] = [];
  socket.on("data", (chunk) => { heard.push(String(chunk)); });
  socket.write("GET /through HTTP/1.1\r\nhost: site.test\r\nconnection: close\r\n\r\n");
  await once(socket, "end");

  expect(heard.join("")).toMatch(/^HTTP\/1\.1 200 OK[^]*answer to \/through$/u);
  expect(proxy.dialed).toStrictEqual([`${PUBLIC} 443`]);
});

test("[RENDERER-4] a tunnel whose browser goes away leaves the proxy working", async () => {
  const proxy = await proxied({ lookup: () => PUBLIC });
  const { outcome, socket } = await tunneled(proxy, "site.test:443");
  socket.destroy();

  expect(outcome).toBe("200");
  expect(await fetched(proxy, ["http://site.test/"])).toMatchObject({ text: "reached" });
});

test("[RENDER-22] the proxy itself is for this computer only", async () => {
  const { listens } = await proxied();

  expect(listens).toMatchObject({ address: "127.0.0.1" });
});

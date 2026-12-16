import { expect, test } from "vitest";
import { called, get, opened, POLICY, published, shown, started } from "./support/app.ts";
import { HTML, op, PAGE } from "./support/store.ts";

const withCsp = (csp: Record<string, unknown>): [string, Record<string, unknown>] => ["pages_publish", { opId: op(1), pageId: PAGE, baseVersion: 0, title: "Page", content: { kind: "html", html: HTML, csp } }];

/** The policy of a page published with this `csp`. */
const policyOf = async (csp: Record<string, unknown>): Promise<string[]> => {
  const { server, src } = await shown({ csp });
  return String((await get(server.app, [src])).headers.get("content-security-policy")).split("; ");
};

test("[FILES-11] a view may show an image, a sound or a film from a blob: or data: URL", async () => {
  await expect(policyOf({})).resolves.toStrictEqual(expect.arrayContaining(["img-src 'self' data: blob:", "media-src 'self' data: blob:"]));
});

const SOURCES = "https://cdn.test http://cdn.test:80 wss://*.live.test:8443 ws://live.test";

test.each([
  ["resourceDomains", ["script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'", "media-src 'self' data: blob:"]],
  ["connectDomains", ["connect-src 'self'"]],
  ["frameDomains", ["frame-src http://*.localhost:4747"]],
  ["baseUriDomains", ["base-uri"]],
])("[CMD-11] a page may name the %s of its policy", async (field, directives) => {
  const policy = await policyOf({ [field]: SOURCES.split(" ") });
  const unchanged = POLICY.split("; ").filter((directive) => !directives.some((start) => directive.startsWith(start)));

  expect(policy).toHaveLength(12);
  expect(policy).toStrictEqual(expect.arrayContaining([...unchanged, ...directives.map((start) => `${start} ${SOURCES}`)]));
});

test.each([
  ["https://a.test; script-src *"],
  ["https://a.test, default-src *"],
  ["https://a.test https://b.test"],
  ["https://a.test\r\nset-cookie: a=b"],
  ["https://a.test\n"],
  [" https://a.test"],
  ["'unsafe-eval'"],
  ["'none'"],
  ["*"],
  ["https:"],
  ["https://*"],
  ["https://*."],
  ["https://a*.test"],
  ["https://a.*"],
  ["https://.test"],
  ["https://a.test."],
  ["https://a.test/path"],
  ["https://a.test:*"],
  ["https://a.test:8x"],
  ["https://user@a.test"],
  ["https://K.test"],
  ["javascript://a.test"],
  ["xhttps://a.test"],
  ["data:"],
  [7],
  [["https://a.test"]],
  [{ toString: "https://a.test" }],
])("[SEC-3] [STORE-10] the csp source %j, which is no origin, is refused, with what one is", async (source) => {
  const message = expect.stringMatching(/^content\.csp\.frameDomains\[0\]: must be an origin with no path, such as "https:\/\/cdn\.example" or /u) as unknown;

  await expect(called(await started(), withCsp({ frameDomains: [source] }))).resolves.toMatchObject({ error: "InvalidParams", message });
});

test.each([
  ["http://localhost"],
  ["http://localhost:4747"],
  ["http://LOCALHOST:4747"],
  ["http://localhost:9999"],
  ["ws://localhost:4747"],
  ["http://*.localhost:4747"],
  [`http://${PAGE}.localhost:4747`],
])("[SEC-3] the csp source %j, which could reach the deployment, is dropped", async (source) => {
  const csp = { resourceDomains: [source, "https://kept.test"], frameDomains: [source], baseUriDomains: [source], connectDomains: [source] };
  const policy = await policyOf(csp);

  expect(policy).toStrictEqual(POLICY.replaceAll(/(?<name>script|style|img|font|media)-src [^;]*/gu, "$& https://kept.test").split("; "));
});

test.each([
  ["https://*.example.com", false],
  ["https://*.pages.example.com", false],
  ["https://*.com", false],
  ["https://pages.example.com", false],
  ["https://example.com", true],
  ["https://*.other.example.com", true],
  ["https://mypages.example.com", true],
  ["https://*.ample.com", true],
])("[SEC-3] a page of pages.example.com may load from %s: %s", async (source, allowed) => {
  const server = await started({ origin: "https://pages.example.com" });
  const url = await published(server, { access: "link-read", content: { csp: { connectDomains: [source] } } });
  const { src } = await opened(server.app, { url, to: server.options.origin });
  const policy = String((await get(server.app, [src])).headers.get("content-security-policy"));

  expect(policy).toContain("frame-ancestors https://pages.example.com");
  expect(policy.includes(`connect-src 'self' ${source};`)).toBe(allowed);
});

test.each([
  [`http://${PAGE.replace("1", "2")}.localhost:4747`, true],
  ["http://localhost:4747", false],
  ["https://elsewhere.test", false],
  ["not an origin", false],
])("[FRAME-5] a page opened within the frame origin %s may be framed by it: %s", async (within, framed) => {
  const server = await started();
  const url = await published(server, { access: "link-read" });
  const { src } = await opened(server.app, { url, within });
  const policy = String((await get(server.app, [src])).headers.get("content-security-policy"));

  expect(policy.endsWith(`frame-ancestors http://localhost:4747 ${within}`)).toBe(framed);
  expect(policy).toContain("frame-src http://*.localhost:4747;");
});

test("[STORE-10] a csp field that is not a list is refused", async () => {
  const refused = await called(await started(), withCsp({ resourceDomains: { a: "https://a.test" }, connectDomains: null }));

  expect(refused).toMatchObject({ error: "InvalidParams", message: expect.stringMatching(/connectDomains: must not be null\. Leave it out[\s\S]*resourceDomains: must be a list/u) as unknown });
});

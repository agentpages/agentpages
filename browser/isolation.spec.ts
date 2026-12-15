import { expect, type Locator } from "@playwright/test";
import type { Command } from "./support/command.ts";
import { openDoc, test } from "./support/test.ts";

test("[SEC-1] [SEC-6] a view runs in a sandbox, on an origin of its page's own", async ({ page, agent, command }) => {
  const doc = await agent.publish();
  const editor = await openDoc(page, doc);
  const inside = await editor.evaluate(() => ({ origin: self.origin, opened: window.open("about:blank") }));

  expect(inside).toEqual({ origin: command.origin.replace("//", `//${doc.pageId}.`), opened: null });
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts allow-same-origin allow-downloads");
});

test("[SEC-10] a view does not load in a tab of its own", async ({ page, agent, context }) => {
  const doc = await agent.publish();
  const editor = await openDoc(page, doc);
  const address = await editor.evaluate(() => location.href);
  const response = await (await context.newPage()).goto(address);

  expect(response?.status()).toBe(403);
});

/** Asks the shell for a link, as a view that does what it wants. */
const askFor = (editor: Locator, urls: string[]): Promise<void> =>
  editor.evaluate((_, all) => {
    all.forEach((url, at) => { parent.postMessage({ jsonrpc: "2.0", id: `link-${at}`, method: "ui/open-link", params: { url } }, "*"); });
  }, urls);

test("[SEC-8] a click opens one link however many a view asks for, and the shell shows the next for the viewer to click", async ({ page, agent, command, context }) => {
  const doc = await agent.publish();
  const editor = await openDoc(page, doc);
  const first = context.waitForEvent("page");
  await editor.click();
  await askFor(editor, ["first", "second", "third"].map((path) => `${command.origin}/${path}`));
  const shown = page.getByRole("group", { name: "Link" });
  await expect(shown).toContainText(`This page wants to open ${command.origin}/second`);
  const opened = [(await first).url(), context.pages().length];
  const second = context.waitForEvent("page");
  await shown.getByRole("link").click();

  expect([...opened, (await second).url(), context.pages().length]).toEqual([`${command.origin}/first`, 2, `${command.origin}/second`, 3]);
  await expect(shown).toBeHidden();
});

test("[SEC-3] a view cannot reach into the shell around it", async ({ page, agent, command }) => {
  const doc = await agent.publish();
  const editor = await openDoc(page, doc);
  const reached = await editor.evaluate((_, elsewhere) => {
    const attempts = [
      () => parent.document,
      () => parent.localStorage,
      () => parent.location.href,
      () => Reflect.set(parent.location, "href", elsewhere),
    ];
    return attempts.map((attempt) => {
      try {
        attempt();
        return "allowed";
      } catch (error) {
        return error instanceof DOMException ? error.name : "another error";
      }
    });
  }, command.signin);

  expect(reached).toEqual(["SecurityError", "SecurityError", "SecurityError", "SecurityError"]);
  expect(page.url()).toBe(doc.url);
});

test("[SEC-1] [SEC-3] a view reads neither the session nor what another page stored", async ({ page, agent, context }) => {
  const [first, second] = [await agent.publish(), await agent.publish()];
  const editor = await openDoc(page, first);
  const stored = await editor.evaluate(() => {
    localStorage.setItem("mark", "first");
    document.cookie = "mark=first; domain=localhost";
    return Object.entries(localStorage);
  });
  const other = await openDoc(await context.newPage(), second);
  const found = await other.evaluate(() => ({ stored: Object.entries(localStorage), cookie: document.cookie }));
  const shell = await page.evaluate(() => ({ stored: Object.keys(localStorage), cookie: document.cookie }));

  expect(stored).toEqual([["mark", "first"]]);
  expect(found).toEqual({ stored: [], cookie: "" });
  expect(shell).toEqual({ stored: ["agentpages.session"], cookie: "" });
});

interface Attempt {
  url: string;
  mode: "cors" | "no-cors";
  authorization?: string;
  body: string;
}

/** How each request of a view went: its status, or that the browser failed it. */
const outcomes = (editor: Locator, attempts: Attempt[]): Promise<string[]> =>
  editor.evaluate(
    (_, all) =>
      Promise.all(
        all.map(({ url, mode, authorization, body }) =>
          fetch(url, { method: "POST", mode, body, credentials: "include", headers: authorization === undefined ? {} : { authorization, "content-type": "application/json" } }).then(
            ({ status }) => String(status),
            () => "failed",
          ),
        ),
      ),
    attempts,
  );

interface Held {
  command: Command;
  /** The link of a page. */
  url: string;
  session: string;
}

/** Requests that each would do something, if the view held what only others hold. */
const attemptsWith = ({ command: { origin, token }, url, session }: Held): Attempt[] => {
  const view = JSON.stringify({ method: "agentpages/identity/get", params: {}, url, requestId: "r" });
  const list = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
  return [
    { url: `${origin}/view`, mode: "cors", authorization: `Session ${session}`, body: view },
    { url: `${origin}/open`, mode: "cors", authorization: `Session ${session}`, body: JSON.stringify({ url, requestId: "r" }) },
    { url: `${origin}/mcp`, mode: "cors", authorization: `Bearer ${token}`, body: list },
    { url: `${origin}/signin`, mode: "cors", body: JSON.stringify({ token }) },
  ];
};

[false, true].forEach((bypassCSP) => {
  test.describe(bypassCSP ? "a view without its policy" : "a view", () => {
    test.use({ bypassCSP });

    test("[SEC-7] gets no answer from the server, even with the session and the token", async ({ page, agent, command }) => {
      const doc = await agent.publish();
      const editor = await openDoc(page, doc);
      const session = await page.evaluate(() => String(localStorage.getItem("agentpages.session")));
      const attempts = attemptsWith({ command, url: doc.url, session });

      expect(await outcomes(editor, attempts)).toEqual(["failed", "failed", "failed", "failed"]);
    });
  });
});

/** The routes of the requests in a log that the server answered with 403. */
const refusedRoutes = (log: string): string[] =>
  [...log.matchAll(/"route":"(?<route>\w+)","status":403,/gu)].map(([, route]) => String(route));

test.describe("a view without its policy", () => {
  test.use({ bypassCSP: true });

  test("[SEC-7] is refused by the server when it asks without reading the answer", async ({ page, agent, command }) => {
    const doc = await agent.publish();
    const editor = await openDoc(page, doc);
    const before = command.log().length;
    const attempts = ["view", "open", "host", "mcp", "signin"].map((path): Attempt => ({ url: `${command.origin}/${path}`, mode: "no-cors", body: JSON.stringify({ token: command.token }) }));
    await outcomes(editor, attempts);

    await expect.poll(() => refusedRoutes(command.log().slice(before)).toSorted()).toEqual(["host", "mcp", "open", "other", "view"]);
  });
});

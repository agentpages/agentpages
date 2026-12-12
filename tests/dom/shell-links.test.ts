import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { settle } from "../support/host.ts";
import { button, discard, find, frameView, mounted, prepare, textOf } from "../support/shell-dom.ts";

beforeEach(prepare);

afterEach(discard);

const ADDRESS = "https://example.test/a?b";

/** A page that asks to open a link, when the viewer has just clicked or not. Resolves with the windows the shell opened. */
const asking = async (isActive: boolean, url = ADDRESS): Promise<unknown[][]> => {
  const opened = vi.fn<typeof window.open>();
  vi.stubGlobal("open", opened);
  vi.stubGlobal("navigator", { userActivation: { isActive } });
  await mounted();
  frameView().say({ jsonrpc: "2.0", id: 1, method: "ui/open-link", params: { url } });
  await settle();
  return opened.mock.calls;
};

test("[SEC-8] [SEC-9] a link is opened in a new tab without opener or referrer, when the viewer has just clicked", async () => {
  expect(await asking(true)).toStrictEqual([[ADDRESS, "_blank", "noopener,noreferrer"]]);
  expect(find("#link").hidden).toBe(true);
});

test("[SEC-8] [SEC-9] a link the viewer did not click is shown with its whole address, and opened by nothing but their click on it", async () => {
  const opened = await asking(false);
  const link = find("#link a");
  const attributes = Object.fromEntries([...link.attributes].map(({ name, value }) => [name, value]));

  expect([opened, find("#link").hidden, textOf("#link p")]).toStrictEqual([[], false, `This page wants to open ${ADDRESS}`]);
  expect(attributes).toStrictEqual({ href: ADDRESS, target: "_blank", rel: "noopener noreferrer" });
  expect([find("#link").getAttribute("role"), find("#link").getAttribute("aria-label")]).toStrictEqual(["group", "Link"]);
});

test("[SEC-8] the address of a link is text, whatever it holds", async () => {
  await asking(false, "https://example.test/#<b>");

  expect(textOf("#link a")).toBe("https://example.test/#%3Cb%3E");
  expect(document.querySelector("#link b")).toBeNull();
});

test.each([
  ["opens it", (): void => { find("#link a").click(); }],
  ["dismisses it", (): void => { button("Dismiss").click(); }],
])("[SEC-8] a link is hidden once the viewer %s", async (_name, act) => {
  await asking(false);
  act();

  expect([find("#link").hidden, find("#link a").getAttribute("href")]).toStrictEqual([true, ADDRESS]);
});

test("[SEC-8] no link is shown of a page that asks for none", async () => {
  await mounted();

  expect(find("#link").hidden).toBe(true);
  expect(find("#link a").hasAttribute("href")).toBe(false);
});

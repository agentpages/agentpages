import { type Collected, createCollector } from "./diagnostics.js";
import { createQuiet, type Quiet } from "./quiet.js";

interface PageRequest {
  url(): string;
  failure(): { errorText: string } | null;
}

interface PageResponse {
  url(): string;
  status(): number;
}

interface ConsoleMessage {
  type(): string;
  text(): string;
  args(): unknown[];
}

/** As much of a page of Playwright as is watched. */
export interface WatchedPage {
  on(event: "request" | "requestfinished" | "requestfailed", heard: (request: PageRequest) => void): unknown;
  on(event: "response", heard: (response: PageResponse) => void): unknown;
  on(event: "console", heard: (message: ConsoleMessage) => void): unknown;
  on(event: "pageerror", heard: (error: Error) => void): unknown;
}

export interface Watch {
  quiet: Quiet["quiet"];
  collected: () => Collected;
}

/** What Chromium says of a request that the policy of a page blocked. */
const BLOCKED = /'(?<url>[^']+)' violates the following Content Security Policy directive/u;

const blockedIn = (text: string): string | undefined => BLOCKED.exec(text)?.groups?.url;

/**
 * Follows a page from before it opens. A console message with arguments is one the page wrote. One without is of the
 * browser, which writes there what the policy of the page blocks.
 */
export const watchPage = (page: WatchedPage): Watch => {
  const { began, ended, quiet } = createQuiet();
  const { add, collected } = createCollector();
  page.on("request", began);
  page.on("requestfinished", ended);
  page.on("requestfailed", (request) => {
    ended(request);
    add({ kind: "request-failed", url: request.url(), reason: request.failure()?.errorText === "csp" ? "csp" : "network" });
  });
  page.on("response", (response) => {
    const status = response.status();
    if (status >= 400) add({ kind: "request-failed", url: response.url(), reason: "http", status });
  });
  page.on("pageerror", (error) => {
    add({ kind: "script-error", message: String(error) });
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const blocked = blockedIn(message.text());
    if (message.args().length > 0) add({ kind: "script-error", message: message.text() });
    else if (blocked !== undefined) add({ kind: "request-failed", url: blocked, reason: "csp" });
  });
  return { quiet, collected };
};

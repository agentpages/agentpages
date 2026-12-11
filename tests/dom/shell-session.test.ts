import { mountSignin } from "@agentpages/shell";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { gate, settle } from "../support/host.ts";
import { blockStorage, boxIn, button, discard, find, keepSession, keptSession, mounted, mountedAnonymously, mountedHere, pass, prepare, refuse, START, textOf, type } from "../support/shell-dom.ts";

const SIGNED_OUT = "You are signed out. Open the sign-in link that agentpages printed, then reload.";

const UNREACHABLE = "The server cannot be reached. Open the sign-in link again.";

/** Opens a sign-in link, at a server that answers with `respond`. */
const signingIn = async (respond: typeof fetch, hash = "#the-token"): Promise<ReturnType<typeof vi.fn<typeof fetch>>> => {
  const asked = vi.fn<typeof fetch>(respond);
  vi.stubGlobal("fetch", asked);
  history.replaceState(null, "", `/signin${hash}`);
  mountSignin(document);
  await settle();
  return asked;
};

const granting = (body: unknown): typeof fetch => () => Promise.resolve(Response.json(body));

beforeEach(prepare);

afterEach(discard);

test("[SEC-3] every request of a signed-in viewer carries their session, and the frame's address does not", async () => {
  const { authorizations } = await mounted();
  expect(authorizations.length).toBeGreaterThan(2);
  expect(new Set(authorizations)).toStrictEqual(new Set(["Session the-session"]));
  expect(document.body.innerHTML).not.toContain("the-session");
});

test("[SHELL-7] an anonymous viewer carries no session", async () => {
  const { authorizations } = await mountedAnonymously();
  expect(new Set(authorizations)).toStrictEqual(new Set([null]));
});

test("[SHELL-7] a viewer whose session is refused while the page opens is signed out, and the session forgotten", async () => {
  await mounted({ status: 401 });
  expect(textOf("[role=status]")).toBe(SIGNED_OUT);
  expect(keptSession()).toBeNull();
});

test("[SHELL-7] a viewer whose session is refused later loses the page", async () => {
  const server = await mounted();
  server.status = 401;
  await pass();
  expect(textOf("[role=status]")).toBe(SIGNED_OUT);
  expect(document.querySelector("iframe")).toBeNull();
  expect(keptSession()).toBeNull();
});

test("[SHELL-7] a refused session is not forgotten once the viewer signed in again elsewhere", async () => {
  const server = await mounted();
  server.status = 401;
  keepSession("a-newer-session");
  await pass();
  expect(textOf("[role=status]")).toBe(SIGNED_OUT);
  expect(keptSession()).toBe("a-newer-session");
});

test("[SHELL-7] a viewer who is signed out keeps the comment they were writing", async () => {
  const server = await mounted();
  button("Comments").click();
  type(START, "Half a thought");
  server.status = 401;
  await pass();
  expect([textOf("[role=status]"), find("aside").hidden, boxIn(START).value]).toStrictEqual([SIGNED_OUT, false, "Half a thought"]);
});

test("[SHELL-7] a viewer is signed out even when the browser blocks storage by then", async () => {
  const server = await mounted();
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);
  server.status = 401;
  await pass();
  expect(textOf("[role=status]")).toBe(SIGNED_OUT);
});

test("[SHELL-7] a viewer whose browser blocks storage is anonymous", async () => {
  blockStorage();
  const { authorizations } = await mountedHere();
  expect(new Set(authorizations)).toStrictEqual(new Set([null]));
  expect(textOf("h1")).toBe("A plan");
});

test("[SHELL-6] a sign-in link trades its token for a session, and its address loses the token first", async () => {
  const addresses: string[] = [];
  const asked = await signingIn((...request) => {
    addresses.push(location.href);
    return granting({ session: "a-session" })(...request);
  });
  expect(addresses).toStrictEqual([`${location.origin}/signin`]);
  expect(asked).toHaveBeenCalledExactlyOnceWith(`${location.origin}/signin`, {
    method: "POST",
    credentials: "omit",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: "the-token" }),
  });
  expect([textOf("[role=status]"), keptSession()]).toStrictEqual(["You are signed in.", "a-session"]);
});

/** Follows a link to another fragment of the same page. */
const goTo = (hash: string): void => {
  history.replaceState(null, "", `/signin${hash}`);
  window.dispatchEvent(new Event("hashchange"));
};

test("[SHELL-6] a second sign-in link, opened where the first was, signs in too, and its token leaves the address", async () => {
  const asked = await signingIn(granting({ session: "a-session" }));
  goTo("#second");
  expect(location.hash).toBe("");
  expect(asked).toHaveBeenLastCalledWith(`${location.origin}/signin`, expect.objectContaining({ body: JSON.stringify({ token: "second" }) }));
  await settle();
  goTo("");
  await settle();
  expect([asked.mock.calls.length, textOf("[role=status]")]).toStrictEqual([2, "You are signed in."]);
});

test("[SHELL-6] of two sign-in links the last one is told, whichever is answered last", async () => {
  const first = gate<Response>();
  const asked = await signingIn(() => first.promise);
  asked.mockImplementation(granting({ session: "a-session" }));
  goTo("#second");
  await settle();
  first.open(new Response(null, { status: 401 }));
  await settle();
  expect(textOf("[role=status]")).toBe("You are signed in.");
});

test("[SHELL-6] a sign-in page is named, and says that it is signing in until it is", async () => {
  await signingIn(() => new Promise(() => {}));
  expect([document.title, textOf("header h1"), textOf("main > [data-notice=sign-in] > [role=status]")]).toStrictEqual(["Sign in", "agentpages", "Signing in…"]);
});

test.each<[string, typeof fetch]>([
  ["This sign-in link is not valid. Open the one agentpages printed last.", () => Promise.resolve(new Response(null, { status: 401 }))],
  [UNREACHABLE, () => Promise.reject(new TypeError("Failed to fetch"))],
  [UNREACHABLE, () => Promise.resolve(Response.json({ session: "a-session" }, { status: 500 }))],
  [UNREACHABLE, granting(null)],
  [UNREACHABLE, granting({ session: 1 })],
])("[SHELL-6] a sign-in that failed reads: %s", async (words, respond) => {
  await signingIn(respond);
  expect([textOf("[role=status]"), keptSession()]).toStrictEqual([words, null]);
});

test("[SHELL-6] a sign-in page without a token asks for the link, and the server for nothing", async () => {
  const asked = await signingIn(granting({ session: "a-session" }), "");
  expect(textOf("[role=status]")).toBe("Open the sign-in link that agentpages printed.");
  expect(asked).not.toHaveBeenCalled();
});

test("[SHELL-6] a browser that blocks storage cannot sign in", async () => {
  blockStorage();
  await signingIn(granting({ session: "a-session" }));
  expect(textOf("[role=status]")).toBe("This browser blocks storage, so you cannot sign in.");
});

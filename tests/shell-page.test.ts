import type { Answer } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { failed, gate, LINK, settle, SHOWN, UNKNOWN } from "./support/host.ts";
import { type FrameSubject, opened, openedResult, page, rateLimited, result, type ShellSubject, shellSubject, SRC } from "./support/shell.ts";

const entered = async (subject: ShellSubject = shellSubject()): Promise<ShellSubject & { frame: FrameSubject }> => {
  subject.shell.open();
  await settle();
  const [frame] = subject.frames;
  if (frame === undefined) throw new Error("The shell shows no frame.");
  return { ...subject, frame };
};

test("[SHELL-1] a shell opens the page at its link and shows the version it got", async () => {
  const { opens, frames, screen, shell } = shellSubject();
  shell.open();
  expect(screen()).toStrictEqual({ notice: "opening" });
  await settle();
  expect(opens).toStrictEqual([{ url: LINK, requestId: "id-1" }]);
  expect(frames.map(({ framed }) => framed)).toStrictEqual([{ src: SRC, title: "A plan", version: SHOWN, permissions: {} }]);
  const comments = { shown: false, threads: [], start: { text: "", sending: false } };
  expect(screen()).toStrictEqual({ page: { title: "A plan", access: "link-write", signedIn: true, comments } });
});

test("[SHELL-1] a shell knows an anonymous viewer by the answer to its opening", async () => {
  const subject = shellSubject();
  subject.store.open = () => result({ ...openedResult(), visitor: "anonymous" });
  const { screen } = await entered(subject);
  expect(screen().page?.signedIn).toBe(false);
});

test("[SHELL-7] a viewer who is signed out loses the frame, and keeps the comments and what they were writing", async () => {
  const { frame, shell, screen } = await entered();
  shell.toggleComments();
  shell.write(null, "Half a thought");
  shell.signOut();
  expect(frame.calls).toStrictEqual(["remove"]);
  expect(screen()).toMatchObject({ notice: "signed-out", page: { comments: { shown: true, start: { text: "Half a thought" } } } });
});

test("[SHELL-7] a viewer who is signed out while the page opens stays so", async () => {
  const { shell, screen, frames } = shellSubject();
  shell.open();
  shell.signOut();
  shell.reach(false);
  await settle();
  expect(screen()).toStrictEqual({ notice: "signed-out" });
  expect(frames).toStrictEqual([]);
});

test("[SHELL-7] a viewer who is signed out and whose page opens again has one frame to lose", async () => {
  const { frame, frames, shell } = await entered();
  shell.signOut();
  shell.open();
  await settle();
  expect([frame.calls, frames[1]?.calls]).toStrictEqual([["remove"], []]);
});

/** Reports a version the frame does not show, and lets its view finish. */
const outdate = async (frame: FrameSubject | undefined): Promise<void> => {
  frame?.closed();
  frame?.on({ kind: "version", version: 4 });
  await settle();
};

test("[SHELL-3] a shell whose opening brought an outdated version, twice in a row, waits before it opens again", async () => {
  const { frames, opens, waits, screen } = await entered();
  await outdate(frames[0]);
  expect([opens.length, waits.length]).toStrictEqual([2, 0]);
  await outdate(frames[1]);
  expect([opens.length, waits.map(({ ms }) => ms), frames[1]?.calls]).toStrictEqual([2, [1000], ["close", "remove"]]);
  expect(screen().notice).toBe("opening");
  waits[0]?.end();
  await settle();
  await outdate(frames[2]);
  expect([opens.length, waits.length]).toStrictEqual([3, 2]);
});

test("[SHELL-3] a reload does not wait, and the next new version after it does not either", async () => {
  const { frames, opens, waits, shell } = await entered();
  await outdate(frames[0]);
  await outdate(frames[1]);
  shell.open();
  waits[0]?.end();
  await settle();
  expect(opens).toHaveLength(3);
  await outdate(frames[2]);
  expect([opens.length, waits.length]).toStrictEqual([4, 1]);
});

test.each(["http://localhost:4747/a", "https://pages.test:8443/a"])("[SHELL-2] a frame may be at %s", async (src) => {
  const subject = shellSubject();
  subject.store.open = () => result({ ...openedResult(), src });
  const { frame } = await entered(subject);
  expect(frame.framed.src).toBe(src);
});

test("[SHELL-2] the frame gets the permissions of the version", async () => {
  const subject = shellSubject();
  subject.store.open = () => result({ ...openedResult(), permissions: { camera: {} } });
  const { frame } = await entered(subject);
  expect(frame.framed.permissions).toStrictEqual({ camera: {} });
});

test.each<[string, Answer]>([
  ["private", failed("Forbidden")],
  ["not-found", failed("NotFound")],
  ["failed", failed("Internal")],
  ["failed", UNKNOWN],
  ["failed", result("a page")],
  ["failed", result(null)],
  ["failed", result({ ...openedResult(), page: { ...page(), version: -1 } })],
  ["failed", result({ ...openedResult(), src: 1 })],
  ["failed", result({ ...openedResult(), src: "/frame/a-ticket" })],
  ["failed", result({ ...openedResult(), src: "javascript:alert(1)" })],
  ["failed", result({ ...openedResult(), src: "ftp://page-1.pages.test/frame" })],
  ["failed", result({ ...openedResult(), src: `${new URL(LINK).origin}/frame` })],
  ["failed", result({ ...openedResult(), type: {} })],
  ["failed", result({ ...openedResult(), permissions: ["camera"] })],
  ["failed", result({ ...openedResult(), permissions: "all" })],
  ["failed", result({ ...openedResult(), visitor: "agent" })],
])("[SHELL-4] a page that cannot be opened is %s, for the answer %j", async (notice, answer) => {
  const { store, shell, screen, frames, waits } = shellSubject();
  store.open = () => answer;
  shell.open();
  await settle();
  expect(screen()).toStrictEqual({ notice });
  expect([frames, waits]).toStrictEqual([[], []]);
});

test.each<[number, Answer]>([
  [1000, failed("Unavailable")],
  [1250, rateLimited(250)],
])("[SHELL-5] a shell asks again after %i milliseconds, for the answer %j", async (ms, answer) => {
  const { store, shell, waits, opens, frames } = shellSubject();
  store.open = () => answer;
  shell.open();
  await settle();
  expect(waits.map((wait) => wait.ms)).toStrictEqual([ms]);
  store.open = () => opened();
  waits[0]?.end();
  await settle();
  expect(opens.map(({ requestId }) => requestId)).toStrictEqual(["id-1", "id-2"]);
  expect(frames).toHaveLength(1);
});

test("[SHELL-5] a wait that was overtaken by another opening asks nothing more", async () => {
  const { store, shell, waits, opens, frames } = shellSubject();
  store.open = () => failed("Unavailable");
  shell.open();
  await settle();
  store.open = () => opened();
  shell.open();
  await settle();
  waits[0]?.end();
  await settle();
  expect(opens).toHaveLength(2);
  expect(frames).toHaveLength(1);
});

test("[SHELL-1] an answer to an opening that was overtaken by another is dropped, whichever comes first", async () => {
  const { store, shell, frames, screen } = shellSubject();
  const [late, early] = [gate<Answer>(), gate<Answer>()];
  store.open = () => late.promise;
  shell.open();
  store.open = () => early.promise;
  shell.open();
  early.open(opened({ title: "Newer" }));
  await settle();
  late.open(opened({ title: "Older" }));
  await settle();
  expect(frames.map(({ framed }) => framed.title)).toStrictEqual(["Newer"]);
  expect(screen().page?.title).toBe("Newer");
});

test("[PAGES-19] on a new version the shell lets the view finish, then shows the version in a new frame", async () => {
  const { frame, frames, store, opens, screen } = await entered();
  store.open = () => opened({ version: 4, title: "Version four" });
  frame.on({ kind: "version", version: 4 });
  await settle();
  expect([frame.calls, opens.length]).toStrictEqual([["close"], 1]);
  frame.closed();
  await settle();
  expect(frame.calls).toStrictEqual(["close", "remove"]);
  expect(frames[1]?.framed).toMatchObject({ version: 4, title: "Version four" });
  expect(frames[1]?.calls).toStrictEqual([]);
  expect(screen().page?.title).toBe("Version four");
});

test("[SHELL-3] while a new version opens, the old frame is gone and the rest of the page stays", async () => {
  const { frame, store, shell, screen } = await entered();
  shell.toggleComments();
  store.open = () => gate<Answer>().promise;
  frame.closed();
  frame.on({ kind: "version", version: 4 });
  await settle();
  expect(frame.calls).toContain("remove");
  expect(screen()).toMatchObject({ notice: "opening", page: { title: "A plan", comments: { shown: true } } });
});

test("[SHELL-3] a reload while the view of an old version finishes is the only opening", async () => {
  const { frame, frames, shell, opens } = await entered();
  frame.on({ kind: "version", version: 4 });
  shell.open();
  await settle();
  frame.closed();
  await settle();
  expect(opens).toHaveLength(2);
  expect(frames).toHaveLength(2);
});

test.each([["NotFound", "removed"], ["Forbidden", "private"]] as const)(
  "[HOST-8] a page that became %s is taken away and shown as %s",
  async (error, notice) => {
    const { frame, screen, shell } = await entered();
    frame.on({ kind: "closed", error });
    expect(frame.calls).toStrictEqual(["remove"]);
    expect(screen()).toStrictEqual({ notice });
    shell.reach(false);
    expect(screen()).toStrictEqual({ notice });
  },
);

test("[SHELL-2] a page that is open again after it was taken away gets a new frame, and the old one is left alone", async () => {
  const { frame, frames, shell } = await entered();
  frame.on({ kind: "closed", error: "Forbidden" });
  shell.open();
  await settle();
  shell.open();
  await settle();
  expect(frames.map(({ calls }) => calls)).toStrictEqual([["remove"], ["remove"], []]);
});

test("[REL-23] a view that stopped responding is told, and the rest of the page goes on", async () => {
  const { frame, screen, shell, hosts } = await entered();
  frame.on({ kind: "unresponsive" });
  expect([frame.calls, hosts.length]).toStrictEqual([[], 0]);
  expect(screen()).toMatchObject({ notice: "unresponsive", page: { title: "A plan" } });
  shell.toggleComments();
  expect(screen()).toMatchObject({ notice: "unresponsive", page: { comments: { shown: true } } });
});

test("[REL-23] a reload shows the page in a new frame", async () => {
  const { frame, frames, screen, shell } = await entered();
  frame.on({ kind: "unresponsive" });
  shell.open();
  await settle();
  expect(frames.map(({ calls }) => calls)).toStrictEqual([["remove"], []]);
  expect(screen().notice).toBeUndefined();
});

test("[SHELL-5] a shell whose last call did not reach the Store is reconnecting, until one does", async () => {
  const { shell, screen, shows } = await entered();
  shell.reach(false);
  expect(screen().notice).toBe("reconnecting");
  const before = shows();
  shell.reach(false);
  expect(shows()).toBe(before);
  shell.reach(true);
  expect(screen().notice).toBeUndefined();
});

test("[SHELL-5] a page that cannot be reached is reconnecting while it opens", () => {
  const { shell, screen, store } = shellSubject();
  store.open = () => gate<Answer>().promise;
  shell.open();
  shell.reach(false);
  expect(screen()).toStrictEqual({ notice: "reconnecting" });
  shell.reach(true);
  expect(screen()).toStrictEqual({ notice: "opening" });
});

test("[SHELL-5] a shell starts as one that reaches the Store", async () => {
  const { shell, shows } = await entered();
  const before = shows();
  shell.reach(true);
  expect(shows()).toBe(before);
});

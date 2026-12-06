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

test("a shell opens the page at its link and shows the version it got", async () => {
  const { opens, frames, screen, shell } = shellSubject();
  shell.open();
  expect(screen()).toStrictEqual({ notice: "opening" });
  await settle();
  expect(opens).toStrictEqual([{ url: LINK, requestId: "id-1" }]);
  expect(frames.map(({ framed }) => framed)).toStrictEqual([{ src: SRC, title: "A plan", version: SHOWN, permissions: {} }]);
  const comments = { shown: false, threads: [], start: { text: "", sending: false } };
  expect(screen()).toStrictEqual({ page: { title: "A plan", access: "link-write", signedIn: true, comments } });
});

test("a shell knows an anonymous viewer by the answer to its opening", async () => {
  const subject = shellSubject();
  subject.store.open = () => result({ ...openedResult(), visitor: "anonymous" });
  const { screen } = await entered(subject);
  expect(screen().page?.signedIn).toBe(false);
});

test("a viewer who is signed out loses the page, and an opening under way is over", async () => {
  const { frame, frames, shell, screen } = await entered();
  shell.signOut();
  expect(frame.calls).toStrictEqual(["remove"]);
  expect(screen()).toStrictEqual({ notice: "signed-out" });
  shell.open();
  shell.signOut();
  await settle();
  expect(screen()).toStrictEqual({ notice: "signed-out" });
  expect(frames).toHaveLength(1);
});

test("the frame gets the permissions of the version", async () => {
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
  ["failed", result({ ...openedResult(), permissions: "all" })],
  ["failed", result({ ...openedResult(), visitor: "agent" })],
])("a page that cannot be opened is %s, for the answer %j", async (notice, answer) => {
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
])("a shell asks again after %i milliseconds, for the answer %j", async (ms, answer) => {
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

test("a wait that was overtaken by another opening asks nothing more", async () => {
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

test("an answer to an opening that was overtaken by another is dropped, whichever comes first", async () => {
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

test("while a new version opens, the old frame is gone and the rest of the page stays", async () => {
  const { frame, store, shell, screen } = await entered();
  shell.toggleComments();
  store.open = () => gate<Answer>().promise;
  frame.closed();
  frame.on({ kind: "version", version: 4 });
  await settle();
  expect(frame.calls).toContain("remove");
  expect(screen()).toMatchObject({ notice: "opening", page: { title: "A plan", comments: { shown: true } } });
});

test("a reload while the view of an old version finishes is the only opening", async () => {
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

test("a page that is open again after it was taken away gets a new frame, and the old one is left alone", async () => {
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
  expect([frame.calls, hosts.length]).toStrictEqual([[], 1]);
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

test("a shell whose last call did not reach the Store is reconnecting, until one does", async () => {
  const { shell, screen, shows } = await entered();
  shell.reach(false);
  expect(screen().notice).toBe("reconnecting");
  const before = shows();
  shell.reach(false);
  expect(shows()).toBe(before);
  shell.reach(true);
  expect(screen().notice).toBeUndefined();
});

test("a page that cannot be reached is reconnecting while it opens", () => {
  const { shell, screen, store } = shellSubject();
  store.open = () => gate<Answer>().promise;
  shell.open();
  shell.reach(false);
  expect(screen()).toStrictEqual({ notice: "reconnecting" });
  shell.reach(true);
  expect(screen()).toStrictEqual({ notice: "opening" });
});

test("a shell starts as one that reaches the Store", async () => {
  const { shell, shows } = await entered();
  const before = shows();
  shell.reach(true);
  expect(shows()).toBe(before);
});

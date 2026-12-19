import { expect, test } from "vitest";
import { entered, type EnteredShell } from "./support/shell.ts";

const [TO_A, TO_B] = [{ kind: "link", url: "https://a.test/" }, { kind: "link", url: "https://b.test/" }] as const;

test("[SEC-8] a link of the page is opened when the viewer has just clicked, and is not shown", async () => {
  const { frame, tabs, screen } = await entered();
  frame.on(TO_A);
  expect(tabs.opened).toStrictEqual([TO_A.url]);
  expect(screen().link).toBeUndefined();
});

test.each<[string, (subject: EnteredShell) => void]>([
  ["opens again", ({ shell }) => { shell.open(); }],
  ["is closed", ({ frame }) => { frame.on({ kind: "closed", error: "Forbidden" }); }],
  ["is lost to a viewer who is signed out", ({ shell }) => { shell.signOut(); }],
])("[SEC-8] a link is shown no more when its page %s", async (_name, change) => {
  const subject = await entered();
  subject.tabs.clicked = false;
  subject.frame.on(TO_A);
  change(subject);
  expect(subject.screen().link).toBeUndefined();
});

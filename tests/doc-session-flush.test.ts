import { expect, test } from "vitest";
import { A, accept, fail, land, reading, saved, saving, typeIn, typingOn, undone } from "./support/doc-session.ts";

test("flushing sends at once what would be sent in a while, and only once", async () => {
  const bench = reading([A]);
  typeIn(bench, ["a", "1"]);
  bench.session.flush();
  bench.session.flush();
  const sent = bench.sent.length;
  land(bench);
  await accept(bench);

  expect([sent, bench.sent.length]).toStrictEqual([1, 1]);
  expect(await saved(bench)).toStrictEqual([]);
});

test("flushing while a commit is under way sends no other, and the rest follows it", async () => {
  const bench = typingOn();
  bench.session.flush();
  const sent = bench.sent.length;
  land(bench);
  await accept(bench);

  expect(sent).toBe(1);
  expect(saving(bench)).toStrictEqual(["put a@2 a12"]);
});

test("flushing sends nothing when nothing is unsaved, and says so", () => {
  const bench = reading([A]);
  typeIn(bench, ["a", "1"]);
  undone(bench);
  bench.session.flush();

  expect(bench.sent.length).toBe(0);
  expect(bench.status().saved).toBe(true);
});

test("flushing sends nothing once the person may not write, or the session is closed", async () => {
  const [locked, closed] = [typingOn(), reading([A])];
  await fail(locked, { kind: "closed" });
  locked.session.flush();
  closed.session.close();
  typeIn(closed, ["a", "1"]);
  closed.session.flush();

  expect([locked.sent.length, closed.sent.length]).toStrictEqual([1, 0]);
});

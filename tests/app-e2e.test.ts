import { expect, test } from "vitest";
import { ALICE } from "./support/app.ts";
import { DOC_HTML, publication, type Publication, visit, type Visit } from "./support/app-doc.ts";
import { linesIn, textAt } from "./support/body.ts";
import { isObject } from "./support/json.ts";

type Story = Publication & Visit;

/** An agent's document of two paragraphs, which a person has open. */
const story = async (): Promise<Story> => {
  const published = await publication({ a1: "Alpha", a2: "Beta" });
  const visited = await visit(published);
  await visited.until(() => visited.status.current && linesIn(visited.body).length === 2);
  return Object.assign(visited, published);
};

const isSaved = ({ status }: Story): boolean => status.saved;

test("[TYPES-7] a person opens the document an agent published, in the editor of its type", async () => {
  const tale = await story();

  expect(tale.screen().page).toMatchObject({ title: "Page", access: "private", signedIn: true });
  expect(linesIn(tale.body)).toStrictEqual(["Alpha", "Beta"]);
  await expect(tale.html()).resolves.toBe(DOC_HTML);
  expect(tale.reported).toStrictEqual([]);
});

const hasAll = (tale: Story): boolean => isSaved(tale) && linesIn(tale.body).length === 3;

test("[STATE-21] a person types in one block while an agent writes, and both have both", async () => {
  const tale = await story();
  textAt(tale.body, 1).insert(4, " of the person");
  await tale.write("a1", "Alpha of the agent");
  await tale.write("a3", "Gamma");
  await tale.until(() => hasAll(tale));

  expect(linesIn(tale.body)).toStrictEqual(["Alpha of the agent", "Beta of the person", "Gamma"]);
  await expect(tale.read()).resolves.toStrictEqual({ a1: "Alpha of the agent", a2: "Beta of the person", a3: "Gamma" });
});

const bodiesOn = ({ screen }: Story): string[] =>
  screen().page?.comments.threads.flatMap(({ thread }) => thread.entries.map(({ body }) => body)) ?? [];

test("[COMMENTS-2] a person comments, the agent reads it and replies, and the person sees the reply", async () => {
  const tale = await story();
  tale.shell.write(null, "Is this right?");
  tale.shell.send(null);
  await tale.until(() => bodiesOn(tale).length === 1);
  const [thread] = await tale.comments();
  await tale.reply(String(thread?.id), "It is.");
  await tale.until(() => bodiesOn(tale).length === 2);

  expect(thread?.entries).toMatchObject([{ author: { name: ALICE.name }, body: "Is this right?" }]);
  expect(bodiesOn(tale)).toStrictEqual(["Is this right?", "It is."]);
});

const ANY_ID: unknown = expect.any(String);

/** The `viewer` of every answer a view got. */
const viewersIn = (heard: unknown[]): unknown[] =>
  heard
    .filter(isObject)
    .flatMap(({ result }) => (isObject(result) && Object.hasOwn(result, "viewer") ? [result.viewer] : []));

test("[SEC-3] [IDENT-4] a view learns the id and the name of the person, and neither their session nor any other secret", async () => {
  const tale = await story();
  textAt(tale.body, 0).insert(0, "!");
  await tale.until(async () => (await tale.read()).a1 === "!Alpha");
  await tale.identify();
  const text = JSON.stringify([tale.heard, tale.frame(), await tale.html()]);
  const secrets = [tale.proof, ALICE.token, ALICE.key, tale.url, String(tale.url.split("/").at(-1))];
  const viewers = viewersIn(tale.heard);

  expect(viewers).toStrictEqual([{ id: ANY_ID, name: ALICE.name }]);
  expect(text).toContain(ALICE.name);
  expect(secrets.filter((secret) => text.includes(secret))).toStrictEqual([]);
});

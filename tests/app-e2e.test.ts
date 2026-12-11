import type { DocStatus } from "@agentpages/doc";
import { expect, test } from "vitest";
import { ALICE } from "./support/app.ts";
import { DOC_HTML, publication, saying, type Publication, visit, type Visit } from "./support/app-doc.ts";
import { shown, typeIn } from "./support/doc-session.ts";
import { isObject } from "./support/json.ts";

interface Story extends Publication, Visit {
  statuses: DocStatus[];
}

/** An agent's document of two paragraphs, which a person has open. */
const story = async (): Promise<Story> => {
  const published = await publication({ a1: "Alpha", a2: "Beta" });
  const visited = await visit(published);
  const statuses: DocStatus[] = [];
  visited.session.watch((_editor, status) => {
    statuses.push(status);
  });
  await visited.until(() => statuses.at(-1)?.current === true && visited.session.editor().doc.childCount === 2);
  return { ...published, ...visited, statuses };
};

const isSaved = ({ statuses }: Story): boolean => statuses.at(-1)?.saved === true;

const savedWith = (tale: Story, line: string): boolean => isSaved(tale) && shown(tale).includes(line);

const keptText = (tale: Story): boolean => isSaved(tale) && tale.statuses.some(({ notice }) => notice === "kept-yours");

test("[TYPES-7] a person opens the document an agent published, in the editor of its type", async () => {
  const tale = await story();

  expect(tale.screen().page).toMatchObject({ title: "Page", access: "private", signedIn: true });
  expect(shown(tale)).toStrictEqual(["a1: Alpha", "a2: Beta"]);
  await expect(tale.html()).resolves.toBe(DOC_HTML);
  expect(tale.reported).toStrictEqual([]);
});

test("[STATE-21] a person edits one block while an agent edits another, and both see both", async () => {
  const tale = await story();
  typeIn(tale, ["a2", " of the person"]);
  await tale.write("a1", "Alpha of the agent");
  await tale.until(() => savedWith(tale, "a1: Alpha of the agent"));

  expect(shown(tale)).toStrictEqual(["a1: Alpha of the agent", "a2: Beta of the person"]);
  await expect(tale.read()).resolves.toStrictEqual({ a1: saying("Alpha of the agent"), a2: saying("Beta of the person") });
});

test("an agent rewrites the block a person is typing in, and the text of the person wins", async () => {
  const tale = await story();
  typeIn(tale, ["a2", " of the person"]);
  await tale.write("a2", "Beta of the agent");
  await tale.until(() => keptText(tale));

  expect(shown(tale)).toStrictEqual(["a1: Alpha", "a2: Beta of the person"]);
  await expect(tale.read()).resolves.toStrictEqual({ a1: saying("Alpha"), a2: saying("Beta of the person") });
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
  typeIn(tale, ["a2", "!"]);
  await tale.until(() => isSaved(tale));
  await tale.identify();
  const text = JSON.stringify([tale.heard, tale.frame(), await tale.html()]);
  const secrets = [tale.proof, ALICE.token, ALICE.key, tale.url, String(tale.url.split("/").at(-1))];
  const viewers = viewersIn(tale.heard);

  expect(viewers).toStrictEqual([{ id: ANY_ID, name: ALICE.name }]);
  expect(text).toContain(ALICE.name);
  expect(secrets.filter((secret) => text.includes(secret))).toStrictEqual([]);
});

import { type Op, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import type { FrameLocator, Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { agentAt, type Deployment } from "../../tests/support/agent.ts";
import { deckOps, type DeckSaid } from "../../tests/support/slides.ts";

/** A deck that an agent published. */
export interface PublishedDeck {
  pageId: string;
  url: string;
  commit: (ops: Op[]) => Promise<void>;
  /** Lets everyone who has the link read the deck, and resolves with the link. */
  share: () => Promise<string>;
  /** The picture an agent gets of the page, at the size that it has when the agent names none. */
  render: () => Promise<Buffer>;
}

type Client = Awaited<ReturnType<typeof agentAt>>;

const called = async (agent: Client, [name, input]: [string, Record<string, unknown>]): Promise<Awaited<ReturnType<Client["callTool"]>>> => {
  const answer = await agent.callTool({ name, arguments: input });
  const { isError = false, structuredContent } = answer;
  if (isError) throw new Error(`${name} failed: ${JSON.stringify(structuredContent)}`);
  return answer;
};

interface Photo {
  mimeType: string;
  blob: string;
}

const SUNSET = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#1b2a49"/><stop offset="1" stop-color="#f2a65a"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/></svg>`;

/** A picture in place of a photo. */
export const PHOTO: Photo = { mimeType: "image/svg+xml", blob: Buffer.from(SUNSET).toString("base64") };

interface DeckToPublish extends DeckSaid {
  html: string;
  title?: string;
  /** What the two photos are that the decks of the tests name. */
  photos?: Record<"dusk" | "arches", Photo>;
}

/** Publishes a deck from HTML, with the photos that the decks of the tests name. */
export const publishDeck = async (deployment: Deployment, { html, title = "Deck", photos = { dusk: PHOTO, arches: PHOTO }, ...said }: DeckToPublish): Promise<PublishedDeck> => {
  const agent = await agentAt(deployment);
  const pageId = randomUUID();
  const { structuredContent } = await called(agent, ["pages_publish", { opId: randomUUID(), pageId, baseVersion: 0, title, content: { kind: "type", typeId: "slides" } }]);
  const published = validate(TOOL_SCHEMAS.pages_publish.result, structuredContent);
  if (!published.ok) throw new Error("The page was not published.");
  const commit = async (ops: Op[]): Promise<void> => {
    await called(agent, ["state_commit", { pageId, scope: "page", opId: randomUUID(), ops }]);
  };
  await Promise.all(Object.entries(photos).map(([id, photo]) => called(agent, ["files_put", { pageId, opId: randomUUID(), id, name: id, ...photo }])));
  await commit(deckOps(html, said));
  return {
    pageId,
    url: published.value.url,
    commit,
    share: async () => {
      const shared = validate(TOOL_SCHEMAS.pages_set_access.result, (await called(agent, ["pages_set_access", { pageId, opId: randomUUID(), access: "link-read" }])).structuredContent);
      if (!shared.ok) throw new Error("The page was not shared.");
      return shared.value.url;
    },
    render: async () => {
      const { content } = await called(agent, ["pages_render", { pageId }]);
      return Buffer.from(content.flatMap((one) => (one.type === "image" ? [one.data] : [])).join(""), "base64");
    },
  };
};

/** Opens a deck, with a click beside the slide: a browser does not always give a frame the focus that it takes when it opens. */
export const openDeck = async (page: Page, { url }: Pick<PublishedDeck, "url">): Promise<FrameLocator> => {
  await page.goto(url);
  const view = page.frameLocator("iframe");
  await view.locator(".box section").waitFor();
  await view.locator(".stage").click({ position: { x: 4, y: 4 } });
  return view;
};

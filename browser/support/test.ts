import { expect, type Locator, type Page, test as base } from "@playwright/test";
import { type Agent, agentOn, type Doc } from "./agent.ts";
import { type Command, startCommand } from "./command.ts";

interface Fixtures {
  agent: Agent;
}

interface WorkerFixtures {
  command: Command;
}

/** A test with the running command, an agent of its user, and a page of a browser that the user signed in. */
export const test = base.extend<Fixtures, WorkerFixtures>({
  command: [
    async ({ browserName }, use) => {
      const command = await startCommand(browserName);
      await use(command);
      await command.stop();
    },
    { scope: "worker" },
  ],
  agent: async ({ command }, use) => {
    await use(await agentOn(command));
  },
  page: async ({ page, command }, use) => {
    await page.goto(command.signin);
    await expect(page.getByRole("status")).toHaveText("You are signed in.");
    await use(page);
  },
});

/** What a test on a phone uses. */
export const PHONE = { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true };

/** Opens a document, and resolves with its editor once it can be written in. */
export const openDoc = async (page: Page, { url }: Doc): Promise<Locator> => {
  await page.goto(url);
  const editor = page.frameLocator("iframe").getByRole("textbox", { name: "Document" });
  await expect(editor).toHaveAttribute("contenteditable", "true");
  return editor;
};

/** Puts the caret after the first `offset` characters of a block. */
export const placeCaret = async (block: Locator, offset: number): Promise<void> => {
  await block.click({ position: { x: 1, y: 5 } });
  await Array.from({ length: offset }).reduce<Promise<void>>(async (before) => {
    await before;
    await block.page().keyboard.press("ArrowRight");
  }, Promise.resolve());
};

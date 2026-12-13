import { fileURLToPath } from "node:url";
import type * as slidesApi from "@agentpages/slides";
import type { Page } from "@playwright/test";
import { build } from "tsdown";
import { accepted } from "../../tests/support/deck-html.ts";

declare global {
  interface Window {
    slides: typeof slidesApi;
  }
}

/** The PowerPoint file that a browser makes of a deck. */
export const pptxFrom = async (page: Page, html: string): Promise<Uint8Array> => {
  const { bundles } = await build({
    config: false, entry: fileURLToPath(import.meta.resolve("@agentpages/slides")), outputOptions: { name: "slides" }, deps: { alwaysBundle: /./u }, format: "iife", platform: "browser", write: false, clean: false, dts: false,
  });
  const script = bundles.flatMap(({ chunks }) => chunks).find((chunk) => chunk.type === "chunk");
  if (script?.type !== "chunk") throw new Error("Missing browser entry");
  await page.goto("about:blank");
  await page.setContent("<!doctype html>");
  await page.addScriptTag({ content: script.code });
  const { slides, contents, added } = accepted(html);
  const bytes = await page.evaluate(async ({ sources, entries, theme }) => {
    const result = await window.slides.pptxOf({
      canvas: { width: 1920, height: 1080 }, theme,
      slides: sources.map((_, at) => ({ id: String(at) })),
      slide: (id) => {
        const source = sources[Number(id)];
        if (source === undefined) throw new Error(id);
        return { slide: source.slide, notes: source.notes, contents: new Map(entries) };
      },
    });
    return Array.from(result.bytes);
  }, { sources: slides, entries: Array.from(contents), theme: added });
  return new Uint8Array(bytes);
};

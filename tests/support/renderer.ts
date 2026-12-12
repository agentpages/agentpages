import type { Picture, Rendered, Renderer, RenderJob } from "@agentpages/server";

/** A picture of a page with nothing wrong. Its bytes are no PNG. */
export const PICTURE: Picture = { png: "UE5H", size: { width: 1280, height: 800 }, settled: true, page: { width: 1280, height: 2400 }, diagnostics: [], diagnosticsTruncated: false };

export interface FakeRenderer {
  renderer: Renderer;
  /** Every job it was given. */
  jobs: RenderJob[];
}

/** A renderer that answers every job the same: with a picture, with another outcome, or by failing. */
export const rendererOf = (answer: Picture | Exclude<Rendered, { kind: "picture" }> | Error): FakeRenderer => {
  const jobs: RenderJob[] = [];
  const rendered = (): Rendered => {
    if (answer instanceof Error) throw answer;
    return "png" in answer ? { kind: "picture", picture: answer } : answer;
  };
  const renderer: Renderer = {
    limits: { maxWidth: 1400, maxHeight: 900, settleTimeoutMs: 10_000 },
    render: async (begin) => {
      jobs.push(await begin());
      return rendered();
    },
  };
  return { renderer, jobs };
};

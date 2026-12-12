import type { Picture, Rendered, Renderer, RenderJob } from "@agentpages/server";

/** A picture, whose size is that of the window when it does not say. */
type Shown = Omit<Picture, "size"> & Partial<Pick<Picture, "size">>;

/** A picture of a page with nothing wrong. Its bytes are no PNG. */
export const PICTURE: Shown = { png: "UE5H", settled: true, page: { width: 1280, height: 2400 }, diagnostics: [], diagnosticsTruncated: false };

export interface FakeRenderer {
  renderer: Renderer;
  /** Every job it was given. */
  jobs: RenderJob[];
}

/** A renderer that answers every job the same: with a picture, with another outcome, or by failing. */
export const rendererOf = (answer: Shown | Exclude<Rendered, { kind: "picture" }> | Error): FakeRenderer => {
  const jobs: RenderJob[] = [];
  const rendered = ({ viewport }: RenderJob): Rendered => {
    if (answer instanceof Error) throw answer;
    return "png" in answer ? { kind: "picture", picture: { size: viewport, ...answer } } : answer;
  };
  const renderer: Renderer = {
    limits: { maxWidth: 1400, maxHeight: 900, settleTimeoutMs: 10_000 },
    render: async (begin) => {
      const job = await begin();
      jobs.push(job);
      return rendered(job);
    },
  };
  return { renderer, jobs };
};

/** The same picture, as the process of a render says it. */
export const TAKEN: Extract<Rendered, { kind: "picture" }> = { kind: "picture", picture: { ...PICTURE, size: { width: 400, height: 300 } } };

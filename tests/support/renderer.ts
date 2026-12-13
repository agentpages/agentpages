import type { Picture, Rendered, Renderer, RenderJob } from "@agentpages/server";
import { gate, settle } from "./host.ts";

/** A picture of a page with nothing wrong. Its bytes are no PNG. */
export const PICTURE: Picture = { data: "UE5H", settled: true, page: { width: 1280, height: 2400 }, diagnostics: [], diagnosticsTruncated: false };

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
    return "data" in answer ? { kind: "picture", picture: answer } : answer;
  };
  const renderer: Renderer = {
    limits: { maxWidth: 1400, maxHeight: 900, settleTimeoutMs: 10_000 },
    render: (job) => {
      jobs.push(job);
      return Promise.resolve().then(rendered);
    },
  };
  return { renderer, jobs };
};

export interface HeldRenderer extends FakeRenderer {
  /** Ends the render that began first, and lets the next one begin. */
  finish: () => Promise<void>;
}

/** A renderer whose every render takes until the test ends it. */
export const heldRenderer = (): HeldRenderer => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const ends: (() => void)[] = [];
  const render: Renderer["render"] = async (job) => {
    const { promise, open } = gate<void>();
    ends.push(open);
    const rendered = renderer.render(job);
    await promise;
    return rendered;
  };
  return {
    renderer: { ...renderer, render },
    jobs,
    finish: async () => {
      ends.shift()?.();
      await settle();
    },
  };
};

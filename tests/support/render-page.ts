import { type OpenPage, takePicture, type Watch, type WatchedPage, watchPage } from "@agentpages/renderer";
import type { Picture } from "@agentpages/server";
import { Readable } from "node:stream";
import { vi } from "vitest";

/** A request of a page, or the answer to one. */
export const requestTo = (url: string, errorText?: string): { url: () => string; failure: () => { errorText: string } | null } => ({
  url: () => url,
  failure: () => (errorText === undefined ? null : { errorText }),
});

export const answered = (url: string, status: number): { url: () => string; status: () => number } => ({ url: () => url, status: () => status });

/** A console message: one the page wrote, with its arguments, or one of the browser, without any. */
export const message = (text: string, { type = "error", args = [] as unknown[] } = {}): { type: () => string; text: () => string; args: () => unknown[] } => ({
  type: () => type,
  text: () => text,
  args: () => args,
});

export interface Watched {
  watch: Watch;
  /** Plays an event of Playwright. */
  emit: (event: string, value: unknown) => void;
}

export const watched = (): Watched => {
  const events = new Readable();
  const page: WatchedPage = events;
  return {
    watch: watchPage(page),
    emit: (event, value) => {
      events.emit(event, value);
    },
  };
};

export interface Taking {
  /** Every call the page got, oldest first. */
  calls: string[];
  picture: Promise<Picture>;
  emit: Watched["emit"];
  /** Whether the picture was taken. */
  taken: () => boolean;
}

/** Takes a picture of a page, some of whose answers a test chooses. */
export const taking = (page: Partial<OpenPage> = {}, y = 0): Taking => {
  const { watch, emit } = watched();
  const calls: string[] = [];
  const noting = <T>(name: string, answer: () => Promise<T>): Promise<T> => {
    calls.push(name);
    return answer();
  };
  const picture = takePicture(
    {
      loaded: () => noting("loaded", page.loaded ?? (() => Promise.resolve())),
      scrollTo: (top) => noting(`scrollTo ${top}`, () => Promise.resolve()),
      measure: () => noting("measure", page.measure ?? (() => Promise.resolve({ width: 800, height: 2000 }))),
      capture: () => noting("capture", () => Promise.resolve("UE5H")),
    },
    { watch, y, settleTimeoutMs: 10_000 },
  );
  return { calls, picture, emit, taken: () => calls.includes("capture") };
};

/** Lets this much time pass. */
export const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

import { retryWaitMs } from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { numberIn } from "./support/spec.ts";

const BASE_MS = numberIn(/between 0 and `(\d+) × 2ⁿ` milliseconds/u);

const attempt = fc.integer({ min: 0, max: 5 });

const retry = fc.record({ attempt, retryAfterMs: fc.integer({ min: 0, max: 60_000 }) });

const share = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });

test("[REL-12] the wait before retry n is retryAfterMs plus a random share of 250 × 2ⁿ milliseconds", () => {
  fc.assert(
    fc.property(retry, share, ({ attempt: n, retryAfterMs }, random) => {
      const wait = retryWaitMs({ attempt: n, retryAfterMs }, () => random);

      expect(wait).toBeGreaterThanOrEqual(retryAfterMs);
      expect(wait).toBeLessThanOrEqual(retryAfterMs + BASE_MS * 2 ** n);
      expect(retryWaitMs({ attempt: n, retryAfterMs }, () => 0.5)).toBe(retryAfterMs + (BASE_MS * 2 ** n) / 2);
    }),
  );
});

test("[REL-12] without retryAfterMs the wait is the random time alone", () => {
  fc.assert(
    fc.property(attempt, share, (n, random) => {
      expect(retryWaitMs({ attempt: n }, () => random)).toBe(retryWaitMs({ attempt: n, retryAfterMs: 0 }, () => random));
      expect(retryWaitMs({ attempt: n }, () => 0.5)).toBe((BASE_MS * 2 ** n) / 2);
    }),
  );
});

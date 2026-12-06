import type { DocStatus } from "@agentpages/doc";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { happenings, NOTHING_WRONG, played, wrongs } from "./support/doc-scene.ts";

test("whatever a person and an agent do to a page, both end up with the same one, and with all that the other did not change", { timeout: 300_000 }, async () => {
  await fc.assert(
    fc.asyncProperty(happenings, async (all) => {
      const scene = await played(all);
      const statuses: DocStatus[] = [];
      scene.session.watch((_editor, status) => {
        statuses.push(status);
      });
      scene.session.close();

      expect(await wrongs(scene)).toStrictEqual(NOTHING_WRONG);
      expect(statuses).toStrictEqual([{ saved: true, current: true, readOnly: false, refused: [] }]);
    }),
    { numRuns: 150, seed: 11 },
  );
});

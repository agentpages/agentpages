import { expect, test } from "vitest";
import { companyOf, lostIn } from "./support/deck-company.ts";

const NOTHING = { slides: ["s1", "s2", "s3"], doubled: [], words: [], groups: [], styles: [], different: [], refused: [] };

test.each([7919, 15_838, 942_578, 1_256_765])("[DECK-7] [DECK-31] [DECK-36] two agents who edit at the same moment and a person who works offline lose and double nothing (play %i)", async (seed) => {
  const company = await companyOf([seed, 60]);

  await expect(lostIn(company)).resolves.toStrictEqual(NOTHING);
  expect(company.late).toBeGreaterThan(0);
  expect(company.set.size).toBeGreaterThan(10);
  expect(company.groups.size).toBeGreaterThan(10);
}, 60_000);

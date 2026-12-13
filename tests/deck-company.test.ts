import { expect, test } from "vitest";
import { companyOf, lostIn } from "./support/deck-company.ts";

const NOTHING = { slides: ["s1", "s2", "s3"], doubled: [], words: [], groups: [], styles: [], kept: [], untold: [], different: [], refused: [] };

test.each([7919, 31_676, 942_578, 1_256_765])("[DECK-7] [DECK-31] [DECK-36] [DECK-47] two agents who edit at the same moment and a person who works offline lose and double nothing that nobody is told of (play %i)", async (seed) => {
  const company = await companyOf([seed, 90]);

  await expect(lostIn(company)).resolves.toStrictEqual(NOTHING);
  expect(company.told.length).toBeGreaterThan(0);
  expect(company.late).toBeGreaterThan(0);
  expect(company.set.size).toBeGreaterThan(10);
  expect(company.groups.size).toBeGreaterThan(10);
}, 90_000);

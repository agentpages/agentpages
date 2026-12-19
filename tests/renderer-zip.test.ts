import { zipOf } from "@agentpages/renderer";
import JSZip from "jszip";
import { expect, test } from "vitest";

test("[DECK-96] the pictures in a ZIP are named by their place, and the same pictures make the same ZIP", async () => {
  const zip = await zipOf(["UE5H", "Rk9P"]);
  const { files } = await JSZip.loadAsync(zip, { base64: true });

  expect(await Promise.all(Object.values(files).map(async (file) => [file.name, await file.async("string")]))).toStrictEqual([["001.png", "PNG"], ["002.png", "FOO"]]);
  expect(await zipOf(["UE5H", "Rk9P"])).toBe(zip);
  expect(Object.values(files).map(({ date }) => date.toISOString())).toStrictEqual(["1980-01-01T00:00:00.000Z", "1980-01-01T00:00:00.000Z"]);
});

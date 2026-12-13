import { framedIn, zipOf } from "@agentpages/renderer";
import JSZip from "jszip";
import { expect, test } from "vitest";

test("[DECK-96] the pictures in a ZIP are named by their place, and the same pictures make the same ZIP", async () => {
  const zip = await zipOf(["UE5H", "Rk9P"]);
  const { files } = await JSZip.loadAsync(zip, { base64: true });

  expect(await Promise.all(Object.values(files).map(async (file) => [file.name, await file.async("string")]))).toStrictEqual([["001.png", "PNG"], ["002.png", "FOO"]]);
  expect(await zipOf(["UE5H", "Rk9P"])).toBe(zip);
  expect(Object.values(files).map(({ date }) => date.toISOString())).toStrictEqual(["1980-01-01T00:00:00.000Z", "1980-01-01T00:00:00.000Z"]);
});

const ARCHIVE = `X-Snapshot-Content-Location: kept
Snapshot-Content-Location: https://pages.test/render/pass
Content-Type: multipart/related; boundary="MARK"

--MARK
Content-Type: text/html
Content-Location: https://pages.test/render/pass

outer
--MARK
Content-Type: text/css
Content-Location: https://pages.test/a.css

a style that says Content-Type: text/html
--MARK
Content-Type: text/html
X-Content-Location: kept
Content-Location: https://page.test/

page of boundary="OTHER"
Content-Location: https://words.test/
--MARK--
`;

test("[DECK-92] the archive that is printed is of the page in the frame, with all that was in the one around it", () => {
  const [head, ...parts] = framedIn(ARCHIVE).split("--MARK\n");

  expect(head).toBe(`X-Snapshot-Content-Location: kept\nSnapshot-Content-Location: https://page.test/\nContent-Type: multipart/related; boundary="MARK"\n\n`);
  expect(parts.map((part) => part.split("\n\n")[1])).toStrictEqual([
    `page of boundary="OTHER"\nContent-Location: https://words.test/\n`,
    "outer\n",
    "a style that says Content-Type: text/html\n--MARK--\n",
  ]);
});

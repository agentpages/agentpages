import { framedIn, zipOf } from "@agentpages/renderer";
import JSZip from "jszip";
import { expect, test } from "vitest";

test("[DECK-96] the pictures in a ZIP are named by their place, and the same pictures make the same ZIP", async () => {
  const zip = await zipOf(["UE5H", "Rk9P"]);
  const { files } = await JSZip.loadAsync(zip, { base64: true });

  expect(await Promise.all(Object.values(files).map(async (file) => [file.name, await file.async("string")]))).toStrictEqual([["001.png", "PNG"], ["002.png", "FOO"]]);
  expect(await zipOf(["UE5H", "Rk9P"])).toBe(zip);
});

const ARCHIVE = `Snapshot-Content-Location: https://pages.test/render/pass
Content-Type: multipart/related; boundary="MARK"

--MARK
Content-Type: text/html
Content-Location: https://pages.test/render/pass

outer
--MARK
Content-Type: text/css
Content-Location: https://pages.test/a.css

style
--MARK
Content-Type: text/html
Content-Location: https://page.test/

page
--MARK--
`;

test("[DECK-92] the archive that is printed is of the page in the frame, with all that was in the one around it", () => {
  const framed = framedIn(ARCHIVE);

  expect([...framed.matchAll(/Content-Location: (\S+)/gu)].map(([, address]) => address)).toStrictEqual(["https://page.test/", "https://page.test/", "https://pages.test/render/pass", "https://pages.test/a.css"]);
  expect(framed.endsWith("--MARK--\n")).toBe(true);
});

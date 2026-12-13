const BOUNDARY = /boundary="([^"]+)"/gu;
const HTML = /^Content-Type: text\/html/mu;
const LOCATION = /^Content-Location: .*/gmu;
const SHOWN = /^Snapshot-Content-Location: .*/mu;

/**
 * The page that a document frames, out of an MHTML archive of the document, as an archive of its own. The first HTML
 * in an archive is of the document, and the next is of its first frame. An archive shows the first of its parts.
 */
export const framedIn = (archive: string): string => {
  const [mark] = Array.from(archive.matchAll(BOUNDARY), ([, boundary]) => `--${boundary}`);
  const parts = archive.split(String(mark));
  const page = parts.filter((part) => HTML.test(part)).slice(1, 2);
  const [shown] = page.flatMap((part) => Array.from(part.matchAll(LOCATION), ([line]) => `Snapshot-${line}`));
  const heads = parts.slice(0, 1).map((head) => head.replace(SHOWN, String(shown)));
  return [...heads, ...page, ...parts.slice(1).filter((part) => !page.includes(part))].join(mark);
};

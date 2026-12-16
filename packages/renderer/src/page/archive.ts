const BOUNDARY = /boundary="([^"]+)"/u;
const HTML = /^Content-Type: text\/html/mu;
const LOCATION = /^Content-Location: (.*)/mu;
const SHOWN = /^Snapshot-Content-Location: .*/mu;

/**
 * The page that a document frames, out of an MHTML archive of the document, as an archive of its own. The first HTML
 * in an archive is of the document, and the next is of its first frame. An archive shows the first of its parts.
 */
export const framedIn = (archive: string): string => {
  const mark = `--${BOUNDARY.exec(archive)?.at(1)}`;
  const [head, ...rest] = archive.split(mark);
  const [, page = ""] = rest.filter((part) => HTML.test(part));
  const parts = [page, ...rest.filter((part) => part !== page)];
  return [String(head).replace(SHOWN, `Snapshot-Content-Location: ${LOCATION.exec(page)?.at(1)}`), ...parts].join(mark);
};

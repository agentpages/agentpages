interface Parts {
  title: string;
  /** The name of the asset that fills the body. */
  script: string;
  /** What that script reads, as JSON in the element of this id. */
  data?: { id: string; value: unknown };
}

const jsonElement = ({ id, value }: { id: string; value: unknown }): string => `<script type="application/json" id="${id}">${JSON.stringify(value)}</script>`;

/** A document of the shell, as its README says. Nothing in it comes from a page. */
export const htmlDocument = ({ title, script, data }: Parts): string =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="/assets/shell.css">${data === undefined ? "" : jsonElement(data)}<script type="module" src="/assets/${script}"></script></head><body></body></html>`;

export const htmlResponse = (html: string, headers: Record<string, string> = {}): Response =>
  new Response(html, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });

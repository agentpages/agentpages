interface Parts {
  title: string;
  /** Attributes of the root element. */
  root?: string;
  head: string;
  body: string;
}

/** A document of the server's own. Nothing in it comes from a page. */
export const htmlDocument = ({ title, root = "", head, body }: Parts): string =>
  `<!doctype html><html lang="en"${root}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>${head}</head><body>${body}</body></html>`;

export const htmlResponse = (html: string, headers: Record<string, string> = {}): Response =>
  new Response(html, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });

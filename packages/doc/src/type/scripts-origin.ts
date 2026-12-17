const NAME = "scripts-origin";

/** The page of a document, told which origin it loads its scripts from. */
export const withScriptsOrigin = (html: string, origin: string): string => `${html}<meta name="${NAME}" content="${origin}">\n`;

/** The origin that a page made by `withScriptsOrigin` was told. */
export const scriptsOriginOf = (page: Document): string => {
  const told = page.querySelector(`meta[name="${NAME}"]`)?.getAttribute("content");
  if (typeof told !== "string") throw new TypeError("The page does not say where its scripts are: publish it with docType.");
  return told;
};

import { OPENING_MARK } from "@agentpages/renderer";

/**
 * What a frame holds before its view. A browser that runs a view in a process of its own learns the size of the frame
 * only after a first document is in it, so this one looks until it has a size and then gives its place to the view. No
 * event says so in a tab that is hidden.
 */
export const OPENING: string = `<!doctype html><html ${OPENING_MARK}><script>
const open = () => {
  if (innerWidth > 0 && innerHeight > 0) location.replace("/frame/" + location.hash.slice(1));
  else setTimeout(open, 10);
};
open();
</script></html>`;

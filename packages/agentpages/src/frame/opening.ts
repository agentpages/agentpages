import { OPENING_MARK } from "@agentpages/renderer";

/**
 * What a frame holds before its view. A browser that runs a view in a process of its own learns the size of the frame
 * only after a first document is in it, and cannot give it the focus before. So this one waits for a message of the shell,
 * which then has given the focus, looks until it has a size, and gives its place to the view. No event says that there
 * is a size in a tab that is hidden.
 */
export const OPENING: string = `<!doctype html><html ${OPENING_MARK}><script>
const open = () => {
  if (innerWidth > 0 && innerHeight > 0) location.replace("/frame/" + location.hash.slice(1));
  else setTimeout(open, 10);
};
addEventListener("message", open, { once: true });
</script></html>`;

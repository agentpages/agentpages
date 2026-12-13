/** What a thread on a document asks of an agent. */
export const COMMENTS = `# Comments on a document

1. List the threads with \`status: "open"\`.
2. Find the words of a thread: its \`quote\` is what they were when the person chose them. Send it as \`find\`. If it is not there any more, \`search\` for a part of it, or read the document. A thread without a \`quote\` is about the whole document.
3. Do what the last entry asks, if your person would want it. If it is a question, answer it and change nothing.
4. Reply in a sentence or two: what you changed, or why you did not.

Leave the thread open: the person who asked decides whether it is done. Resolve it when you are told to.`;

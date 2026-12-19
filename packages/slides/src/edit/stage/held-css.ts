/** What is on a slide while a person changes it: held, and not read or used. */
export const HELD_CSS = `
:host([data-held]) * { cursor: inherit !important; user-select: none !important; -webkit-user-drag: none; }
:host([data-held]) line :is(path, line, polygon, circle) { pointer-events: auto; }
`;

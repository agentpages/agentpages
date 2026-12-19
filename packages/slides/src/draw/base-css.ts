/**
 * How a slide looks before anything is said of it: as a browser shows HTML, with no margins and paddings, a drawing that
 * is not cut at its box, and the elements that HTML does not know. Nothing of the view around it is inherited.
 */
export const BASE_CSS = `
:host { all: initial; display: block; color-scheme: light; user-select: text; }
* { box-sizing: border-box; margin: 0; padding: 0; }
section { position: relative; width: 100%; height: 100%; overflow: hidden; background: #ffffff; color: #000000; font: 16px serif; isolation: isolate; }
h1 { font-size: 2em; }
svg, img, video { display: block; }
img[data-picture="late"] { background: #8080801f; color: transparent !important; }
svg { overflow: visible; }
a { color: inherit; text-decoration: none; cursor: pointer; }
table { border-collapse: collapse; }
pre { font-family: monospace; }
ul, ol { display: flex; flex-direction: column; }
li > :is(ul, ol) { padding-left: 1.4em; }
shape { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
line { position: absolute; inset: 0; display: block; border: none !important; pointer-events: none; }
chart { display: block; min-height: 120px; }
.behind { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; }
.missing { display: grid; place-items: center; min-height: 120px; padding: 24px; background: #8080801f; color: #808080; font: 28px/1.4 system-ui, sans-serif; text-align: center; }
`;

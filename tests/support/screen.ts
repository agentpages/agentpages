const NO_RECT = { top: 0, bottom: 0, left: 0, right: 0 };

/** A screen with a mouse, unless a test says that it is a phone's. */
export const pointer = { isCoarse: false };

Object.assign(Selection.prototype, { modify: () => {} });

Object.assign(Range.prototype, { getClientRects: () => [], getBoundingClientRect: () => NO_RECT });

Object.assign(window, { matchMedia: (query: string) => ({ matches: query.includes("coarse") && pointer.isCoarse }) });

Object.assign(document, { elementFromPoint: () => null });

Object.assign(Element.prototype, { scrollIntoView: () => {} });

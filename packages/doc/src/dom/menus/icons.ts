export type IconName =
  | "align-center"
  | "align-justify"
  | "align-left"
  | "align-right"
  | "bullet"
  | "check"
  | "code"
  | "comment"
  | "contents"
  | "divider"
  | "down"
  | "duplicate"
  | "grip"
  | "link"
  | "open"
  | "ordered"
  | "pen"
  | "picture"
  | "table"
  | "plus"
  | "quote"
  | "toggle"
  | "trash"
  | "unlink"
  | "up";

/** What each icon draws, in a square of 20. */
export const ICONS: Readonly<Record<IconName, string>> = {
  "align-center": "M3 5h14M6 10h8M4 15h12",
  "align-justify": "M3 5h14M3 10h14M3 15h14",
  "align-left": "M3 5h14M3 10h8M3 15h11",
  "align-right": "M3 5h14M9 10h8M6 15h11",
  bullet: "M8 5h9M8 10h9M8 15h9M3.5 5h.01M3.5 10h.01M3.5 15h.01",
  check: "M4 4h12v12H4zM7 10l2.3 2.3L13.5 7.5",
  code: "M7 6l-4 4 4 4M13 6l4 4-4 4",
  comment: "M4 4h12v9H9l-4 3v-3H4z",
  contents: "M3 5h10M6 10h11M6 15h8",
  divider: "M3 10h14",
  down: "M10 4v12M5 11l5 5 5-5",
  duplicate: "M7 7h9v9H7zM13 7V4H4v9h3",
  grip: "M8 5h.01M12 5h.01M8 10h.01M12 10h.01M8 15h.01M12 15h.01",
  link: "M8.5 11.5l3-3M9 6l1.5-1.5a3.2 3.2 0 0 1 4.5 4.5L13.5 10.5M11 14l-1.5 1.5A3.2 3.2 0 0 1 5 11l1.5-1.5",
  open: "M8 5H5v10h10v-3M11 4h5v5M16 4l-7 7",
  ordered: "M9 5h8M9 10h8M9 15h8M3 4l1.5-.8V8M3 12.4c.3-1.2 2.4-1 2.2.3C5 13.700 3 14.600 3 16h2.400",
  plus: "M10 4v12M4 10h12",
  table: "M3 4h14v12H3zM3 8h14M3 12h14M8 4v12",
  picture: "M3 4h14v12H3zM3 13l4-4 4 4 2-2 4 4M13 7.5h.01",
  pen: "M4 16l.7-3.300L13 4.400l2.600 2.600-8.300 8.300z",
  quote: "M4 4v12M8 6h9M8 10h9M8 14h6",
  toggle: "M4 7l3 3-3 3zM10 6h7M10 10h7M10 14h5",
  trash: "M4 6h12M8 6V4h4v2M6 6l.700 10h6.600L14 6",
  unlink: "M9 6l1.500-1.500a3.200 3.200 0 0 1 4.500 4.500L13.500 10.500M11 14l-1.500 1.500A3.200 3.200 0 0 1 5 11l1.500-1.500M4 4l12 12",
  up: "M10 16V4M5 9l5-5 5 5",
};

const cellOf = (tag: "th" | "td", value: string | number): HTMLTableCellElement => {
  const cell = document.createElement(tag);
  cell.textContent = String(value);
  if (typeof value === "number") cell.className = "number";
  return cell;
};

const rowOf = (tag: "th" | "td", values: readonly (string | number)[]): HTMLTableRowElement => {
  const row = document.createElement("tr");
  row.append(...values.map((value) => cellOf(tag, value)));
  return row;
};

/** Rows as a grid that cannot be typed in: the first row is the header. */
export const gridOf = ([header = [], ...rows]: readonly (readonly (string | number)[])[]): HTMLElement => {
  const table = document.createElement("table");
  const head = document.createElement("thead");
  const body = document.createElement("tbody");
  head.append(rowOf("th", header));
  body.append(...rows.map((row) => rowOf("td", row)));
  table.append(head, body);
  table.className = "grid";
  return table;
};

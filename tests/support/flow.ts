const box = (id: string, text: string): object => ({ id, kind: "shape", text });

const round = (id: string, text: string): object => ({ ...box(id, text), shape: "ellipse" });

const asking = (id: string, text: string): object => ({ ...box(id, text), shape: "diamond" });

const line = (from: string, to: string): object => ({ kind: "line", id: `${from}-${to}`, from, to });

export const arrow = (text: string, ends: [string, string]): object => ({ ...line(...ends), text });

/** How a shop handles an order: 12 boxes, with their last step named first. */
export const ORDER = {
  op: "insert",
  elements: [
    round("closed", "Order closed"),
    round("placed", "Order placed"),
    asking("stock", "In stock?"),
    box("backorder", "Tell the customer when it will be back and put the order on the waiting list"),
    box("restock", "Order from supplier"),
    box("charge", "Charge the card"),
    asking("paid", "Paid?"),
    box("ask", "Ask for another card"),
    box("pack", "Pack"),
    box("label", "Print the label"),
    box("ship", "Ship"),
    box("notify", "Send the tracking number"),
    line("placed", "stock"),
    arrow("yes", ["stock", "charge"]),
    arrow("no, or not enough", ["stock", "backorder"]),
    line("backorder", "restock"),
    line("charge", "paid"),
    arrow("yes", ["paid", "pack"]),
    arrow("no", ["paid", "ask"]),
    line("pack", "label"),
    line("label", "ship"),
    line("ship", "notify"),
    line("notify", "closed"),
  ],
  arrange: { as: "flow" },
};

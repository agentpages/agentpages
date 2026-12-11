import * as Y from "yjs";

/** The id of the item that holds a type that is not a root, which is who made it and when. */
export const idOfType = (type: Y.XmlElement | Y.XmlText): Y.ID | null => Y.createRelativePositionFromTypeIndex(type, 0, -1).type;

/** The items of a text that it shows, and the ones it does not between them, in their order. */
export const itemsShown = (text: Y.XmlText): Y.Item[] => {
  const id = Y.createRelativePositionFromTypeIndex(text, 0).item;
  const items: Y.Item[] = [];
  for (let item = id === null || text.doc === null ? null : Y.getItem(text.doc.store, id); item instanceof Y.Item; item = item.right) items.push(item);
  return items;
};

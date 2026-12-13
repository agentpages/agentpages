/** Makes some nodes all that an element holds, in their order. What stands right already is not touched. */
export const putInOrder = (parent: Element, nodes: readonly Element[]): void => {
  const wanted = new Set(nodes);
  const left = [...parent.children].filter((child) => !wanted.has(child));
  for (const child of left) child.remove();
  let next = parent.firstElementChild;
  for (const node of nodes) {
    if (node === next) next = next.nextElementSibling;
    else parent.insertBefore(node, next);
  }
};

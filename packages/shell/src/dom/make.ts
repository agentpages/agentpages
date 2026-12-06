interface Parts {
  attributes?: Record<string, string>;
  children?: (Node | string)[];
}

/** Makes an element. A string among its children becomes text, never HTML. */
export type Make = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, parts: Parts) => HTMLElementTagNameMap[Tag];

export const maker =
  (document: Document): Make =>
  (tag, { attributes = {}, children = [] }) => {
    const element = document.createElement(tag);
    Object.entries(attributes).forEach(([name, value]) => {
      element.setAttribute(name, value);
    });
    element.append(...children);
    return element;
  };

/** Makes a button that does nothing to a form. */
export const makeButton = (make: Make, [label, press]: [string, () => void]): HTMLButtonElement => {
  const button = make("button", { attributes: { type: "button" }, children: [label] });
  button.addEventListener("click", press);
  return button;
};

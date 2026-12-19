import { DAY_PATTERN, freshId } from "@agentpages/prose";
import { DOC_COLORS, type DocEnum, type DocOption, ENUMS } from "@agentpages/protocol";
import type { Attrs } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import type { Shelf } from "../../shelf/shelf.js";
import { lineButton, make, press } from "../menus/make.js";
import type { ChipMenu, ChipSetup } from "./chips.js";

interface Menu extends ChipSetup {
  view: EditorView;
  shown: ChipMenu;
  close: () => void;
}

const setChip = ({ view, shown: { chip } }: Menu, attrs: Attrs): void => {
  view.dispatch(view.state.tr.setNodeMarkup(chip.from, null, attrs, chip.node.marks));
};

const choose = (menu: Menu, attrs: Attrs) => (): void => {
  setChip(menu, attrs);
  menu.close();
  menu.view.focus();
};

const dateMenu = (menu: Menu): HTMLElement[] => {
  const input = make("input", { attributes: { type: "date", "aria-label": "Date", value: String(menu.shown.chip.node.attrs.day) } });
  input.addEventListener("change", () => {
    if (DAY_PATTERN.test(input.value)) setChip(menu, { day: input.value });
  });
  return [input];
};

const mentionMenu = (menu: Menu): HTMLElement[] => {
  const { people, viewer } = menu.shown.names;
  const known = viewer === null || people.some(({ id }) => id === viewer.id) ? people : [{ id: viewer.id, name: viewer.name ?? "Me" }, ...people];
  return known.map(({ id, name }) => {
    const button = lineButton({ label: id === viewer?.id ? `${name} (you)` : name, sign: "@", act: choose(menu, { id }) });
    press(button, menu.shown.chip.node.attrs.id === id);
    return button;
  });
};

const saveList = (shelf: Shelf, { id, name, options }: DocEnum): void => {
  void shelf.commit([{ op: "put", collection: ENUMS, id, data: { name, options: options.map((option) => ({ ...option })) } }]);
};

const optionRow = (menu: Menu, { list, option }: { list: DocEnum; option: DocOption }): HTMLElement => {
  const others = (changed: Partial<DocOption>): DocOption[] => list.options.map((one) => (one.id === option.id ? { ...one, ...changed } : one));
  const name = make("input", { attributes: { "aria-label": `Name of ${option.name}`, value: option.name, maxlength: "100" } });
  name.addEventListener("change", () => {
    if (name.value.trim() !== "") saveList(menu.shelf, { ...list, options: others({ name: name.value.trim() }) });
  });
  const color = make("select", { attributes: { "aria-label": `Colour of ${option.name}` }, children: ["none", ...DOC_COLORS].map((tint) => make("option", { children: [tint] })) });
  color.value = option.color ?? "none";
  color.addEventListener("change", () => {
    const tint = DOC_COLORS.find((one) => one === color.value);
    saveList(menu.shelf, { ...list, options: list.options.map((one) => (one.id === option.id ? { id: one.id, name: one.name, ...(tint === undefined ? {} : { color: tint }) } : one)) });
  });
  return make("div", { attributes: { class: "option-row" }, children: [name, color] });
};

const addRow = (menu: Menu, list: DocEnum): HTMLElement => {
  const input = make("input", { attributes: { "aria-label": "New choice", placeholder: "New choice", maxlength: "100" } });
  const add = (): void => {
    const name = input.value.trim();
    const id = freshId(new Set(list.options.map((option) => option.id)), menu.random);
    if (name !== "") saveList(menu.shelf, { ...list, options: [...list.options, { id, name }] });
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") add();
  });
  return make("div", { attributes: { class: "option-row" }, children: [input, lineButton({ label: "Add choice", icon: "plus", act: add })] });
};

const pickMenu = (menu: Menu): HTMLElement[] => {
  const { enum: listId, option } = menu.shown.chip.node.attrs;
  const list = menu.shown.names.enums.find(({ id }) => id === listId);
  if (list === undefined) return [make("p", { children: ["Its list of choices is gone."] })];
  const choices = list.options.map((one) => {
    const button = lineButton({ label: one.name, sign: "●", act: choose(menu, { enum: list.id, option: one.id }) });
    button.dataset.tint = one.color ?? "";
    press(button, one.id === option);
    return button;
  });
  const editing = make("details", { children: [make("summary", { children: ["Edit choices"] }), ...list.options.map((one) => optionRow(menu, { list, option: one })), addRow(menu, list)] });
  return [...choices, lineButton({ label: "Clear", sign: "○", act: choose(menu, { enum: list.id, option: "" }) }), editing];
};

const tabMenu = (menu: Menu): HTMLElement[] => {
  const { tabs } = menu.shown.names;
  const target = tabs.find(({ id }) => id === menu.shown.chip.node.attrs.tab);
  const opening = target === undefined ? [make("p", { children: ["This tab was deleted."] })] : [lineButton({ label: `Open ${target.name}`, icon: "open", act: () => { menu.close(); menu.openTab(target.id); } })];
  const others = tabs.filter((tab) => tab !== target).map((tab) => lineButton({ label: `Link to ${tab.name}`, icon: "link", act: choose(menu, { tab: tab.id }) }));
  return [...opening, ...others];
};

/** What can be done to a chip. */
export const menuOf = (menu: Menu): HTMLElement[] => {
  const { name } = menu.shown.chip.node.type;
  if (name === "date") return dateMenu(menu);
  if (name === "mention") return mentionMenu(menu);
  return name === "pick" ? pickMenu(menu) : tabMenu(menu);
};

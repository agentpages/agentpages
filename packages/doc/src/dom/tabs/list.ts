import { type DocTab, MAIN, type Op, type Timers } from "@agentpages/protocol";
import { added, deleted, moved, nested, renamed, stepped } from "../../shelf/moves.js";
import type { Names, Shelf } from "../../shelf/shelf.js";
import { createFloating, type Floating, onOutside } from "../menus/floating.js";
import { iconButton, lineButton, make } from "../menus/make.js";
import { createToast, type Toast } from "./toast.js";

/** The tabs of a document, beside its text: to open one, add one, rename, move, nest and delete them. */
export interface TabList {
  /** Shows the tabs as they are now, and which one is open. */
  show: (current: string) => void;
  close: () => void;
}

export interface TabSetup {
  shelf: Shelf;
  random: () => number;
  timers: Timers;
  /** Opens a tab in the editor. */
  open: (tab: string) => void;
}

interface Tabs extends TabSetup {
  nav: HTMLElement;
  list: HTMLElement;
  menu: Floating;
  toast: Toast;
  current: string;
  /** The tab whose name is being typed. */
  renaming: string | undefined;
  /** The tab being dragged. */
  dragging: string | undefined;
}

const change = (tabs: Tabs, ops: Op[]): void => {
  if (ops.length > 0) void tabs.shelf.commit(ops);
};

const depthOf = (names: Names, tab: DocTab): number => {
  const parent = names.tabs.find(({ id }) => id === tab.parent);
  return parent === undefined ? 0 : 1 + depthOf(names, parent);
};

const finishRenaming = (tabs: Tabs, { id, name }: { id: string; name: string | undefined }): void => {
  tabs.renaming = undefined;
  if (name !== undefined) change(tabs, renamed(tabs.shelf.names(), { id, name }));
  draw(tabs);
};

const nameInput = (tabs: Tabs, tab: DocTab): HTMLInputElement => {
  const input = make("input", { attributes: { "aria-label": "Tab name", class: "tab-name", value: tab.name, maxlength: "100" } });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") finishRenaming(tabs, { id: tab.id, name: input.value });
    if (event.key === "Escape") finishRenaming(tabs, { id: tab.id, name: undefined });
  });
  input.addEventListener("blur", () => {
    if (tabs.renaming === tab.id) finishRenaming(tabs, { id: tab.id, name: input.value });
  });
  return input;
};

const startRenaming = (tabs: Tabs, id: string): void => {
  tabs.menu.hide();
  tabs.renaming = id;
  draw(tabs);
  tabs.list.querySelector<HTMLInputElement>("input.tab-name")?.select();
};

const remove = (tabs: Tabs, tab: DocTab): void => {
  const { ops, undo } = deleted(tabs.shelf.names(), tab.id);
  tabs.menu.hide();
  change(tabs, ops);
  if (tabs.current === tab.id) tabs.open(MAIN);
  tabs.toast.show(`Deleted “${tab.name}”.`, { label: "Undo", act: () => { change(tabs, undo); } });
};

const menuChoices = (tabs: Tabs, tab: DocTab): HTMLElement[] => {
  const act = (ops: (names: Names) => Op[]) => () => {
    tabs.menu.hide();
    change(tabs, ops(tabs.shelf.names()));
  };
  return [
    lineButton({ label: "Rename", icon: "pen", act: () => { startRenaming(tabs, tab.id); } }),
    lineButton({ label: "Move up", icon: "up", act: act((names) => stepped(names, { id: tab.id, step: -1 })) }),
    lineButton({ label: "Move down", icon: "down", act: act((names) => stepped(names, { id: tab.id, step: 1 })) }),
    lineButton({ label: "Put under the tab above", sign: "→", act: act((names) => nested(names, { id: tab.id, inward: true })) }),
    lineButton({ label: "Take out", sign: "←", act: act((names) => nested(names, { id: tab.id, inward: false })) }),
    ...(tab.id === MAIN ? [] : [lineButton({ label: "Delete tab", icon: "trash", act: () => { remove(tabs, tab); } })]),
  ];
};

const openMenu = (tabs: Tabs, { tab, button }: { tab: DocTab; button: HTMLElement }): void => {
  tabs.menu.element.replaceChildren(...menuChoices(tabs, tab));
  tabs.menu.show(button.getBoundingClientRect(), "below");
  tabs.menu.element.querySelector("button")?.focus();
};

/** Where a dragged tab goes: before the tab it is dropped on, or after it when dropped on its lower half. */
const dropped = (tabs: Tabs, { tab, event }: { tab: DocTab; event: DragEvent }): void => {
  const { dragging } = tabs;
  tabs.dragging = undefined;
  if (dragging === undefined || dragging === tab.id || !(event.currentTarget instanceof HTMLElement)) return;
  event.preventDefault();
  const { top, height } = event.currentTarget.getBoundingClientRect();
  const names = tabs.shelf.names();
  const others = names.tabs.filter(({ id }) => id !== dragging);
  const before = event.clientY > top + height / 2 ? others[others.findIndex(({ id }) => id === tab.id) + 1]?.id : tab.id;
  change(tabs, moved(names, { id: dragging, before }));
};

const draggable = (tabs: Tabs, { item, tab }: { item: HTMLElement; tab: DocTab }): void => {
  item.draggable = true;
  item.addEventListener("dragstart", (event) => {
    tabs.dragging = tab.id;
    event.dataTransfer?.setData("text/plain", tab.name);
  });
  item.addEventListener("dragover", (event) => {
    if (tabs.dragging !== undefined) event.preventDefault();
  });
  item.addEventListener("drop", (event) => {
    dropped(tabs, { tab, event });
  });
};

const itemOf = (tabs: Tabs, { tab, depth }: { tab: DocTab; depth: number }): HTMLElement => {
  const isCurrent = tab.id === tabs.current;
  const label = make("button", { attributes: { type: "button", class: "tab", ...(isCurrent ? { "aria-current": "page" } : {}) }, children: [tab.name] });
  label.addEventListener("click", () => { tabs.open(tab.id); });
  const more = iconButton({ label: `Menu of ${tab.name}`, sign: "⋯", act: () => { openMenu(tabs, { tab, button: more }); } });
  more.className = "tab-more";
  more.removeAttribute("tabindex");
  const { canWrite } = tabs.shelf;
  const item = make("li", { attributes: { "data-tab": tab.id, style: `--depth: ${String(depth)}` }, children: [tabs.renaming === tab.id ? nameInput(tabs, tab) : label, ...(canWrite ? [more] : [])] });
  if (canWrite) {
    label.addEventListener("dblclick", () => { startRenaming(tabs, tab.id); });
    draggable(tabs, { item, tab });
  }
  return item;
};

const draw = (tabs: Tabs): void => {
  const names = tabs.shelf.names();
  tabs.nav.dataset.count = String(names.tabs.length);
  tabs.list.replaceChildren(...names.tabs.map((tab) => itemOf(tabs, { tab, depth: depthOf(names, tab) })));
};

const addButton = (tabs: Tabs): HTMLButtonElement => {
  const button = lineButton({
    label: "Add tab",
    icon: "plus",
    act: () => {
      const { id, ops } = added(tabs.shelf.names(), tabs.random);
      change(tabs, ops);
      tabs.open(id);
      startRenaming(tabs, id);
    },
  });
  button.className = "add-tab";
  button.removeAttribute("tabindex");
  return button;
};

/** Puts the list of tabs at the end of an element, after the text in the order of keys, and beside it on the screen. */
export const createTabList = (element: Element, setup: TabSetup): TabList => {
  const list = make("ul");
  const nav = make("nav", { attributes: { class: "tabs", "aria-label": "Tabs" }, children: [list] });
  element.append(nav);
  const tabs: Tabs = { ...setup, nav, list, current: MAIN, renaming: undefined, dragging: undefined, toast: createToast(nav, setup.timers), menu: createFloating({ editor: nav, attributes: { role: "menu", "aria-label": "Tab", class: "floating lines" }, leave: () => {} }) };
  if (setup.shelf.canWrite) nav.append(addButton(tabs));
  const stopOutside = onOutside([tabs.menu.element, nav], () => { tabs.menu.hide(); });
  const stopWatching = setup.shelf.watch(() => { draw(tabs); });
  return {
    show: (current) => {
      tabs.current = current;
      draw(tabs);
    },
    close: () => {
      stopOutside();
      stopWatching();
      tabs.menu.remove();
      tabs.toast.close();
      nav.remove();
    },
  };
};

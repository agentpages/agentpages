import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { MoreLines } from "../tables/controls.js";
import { blocksOf } from "../schema/blocks.js";
import { type BlockMenu, createBlockMenu } from "./block-menu.js";
import { dragBlocks, selectBlock } from "./drag.js";
import { pixels } from "./floating.js";
import { iconButton } from "./make.js";

const SIZE = 24;

/** The handle at the start of a block. */
interface Handle {
  view: EditorView;
  button: HTMLElement;
  menu: BlockMenu;
  /** The block it is beside. */
  element: Element | undefined;
}

const hide = (handle: Handle): void => {
  handle.element = undefined;
  handle.button.hidden = true;
};

const showAt = (handle: Handle, element: Element): void => {
  const { button } = handle;
  const { top, left } = element.getBoundingClientRect();
  const { lineHeight, paddingTop } = getComputedStyle(element);
  handle.element = element;
  button.hidden = false;
  button.style.top = `${top + scrollY + pixels(paddingTop) + (pixels(lineHeight) - SIZE) / 2}px`;
  button.style.left = `${Math.max(0, left + scrollX - SIZE - 2)}px`;
};

const isTouch = (): boolean => matchMedia("(pointer: coarse)").matches;

/** On a phone, where nothing hovers, the handle is beside the block of the caret. */
const followCaret = (handle: Handle): void => {
  const { view } = handle;
  const element = view.dom.children[view.state.selection.$from.index(0)] ?? view.dom;
  if (view.hasFocus() && view.editable) showAt(handle, element);
  else hide(handle);
};

/** The block that is as high on the screen as a pointer. */
const elementAt = ({ dom }: EditorView, y: number): Element | undefined => {
  const { left, width } = dom.getBoundingClientRect();
  const found = document.elementFromPoint(left + width / 2, y);
  return [...dom.children].find((block) => block.contains(found));
};

const isNear = ({ view: { dom } }: Handle, target: Node): boolean => dom.contains(target) || target.contains(dom);

const followPointer = (handle: Handle, { target, clientY }: MouseEvent): void => {
  if (!(target instanceof Node) || handle.button.contains(target) || isTouch()) return;
  if (!handle.view.editable || !isNear(handle, target)) {
    hide(handle);
    return;
  }
  const element = elementAt(handle.view, clientY);
  if (element !== undefined && element !== handle.element) showAt(handle, element);
};

const openMenu = ({ view, menu }: Handle): void => {
  const element = view.dom.children[view.state.selection.$from.index(0)] ?? view.dom;
  menu.open(element.getBoundingClientRect());
};

/** A press of the handle drags its block, or opens its menu. */
const pressed = async (handle: Handle, press: PointerEvent): Promise<void> => {
  const { view, button, element } = handle;
  const block = blocksOf(view.state.doc)[[...view.dom.children].findIndex((node) => node === element)];
  if (block === undefined || press.button !== 0) return;
  press.preventDefault();
  selectBlock(view, block);
  if (await dragBlocks(view, { handle: button, press })) hide(handle);
  else openMenu(handle);
};

const handleOf = (view: EditorView, more: MoreLines): Handle => {
  const button = iconButton({ label: "Block menu", icon: "grip", keys: "Mod-/", act: () => {} });
  button.className = "handle";
  button.hidden = true;
  view.dom.after(button);
  const handle: Handle = { view, button, menu: createBlockMenu(view, more), element: undefined };
  button.addEventListener("pointerdown", (press) => {
    void pressed(handle, press);
  });
  return handle;
};

/** A handle at the start of the block under the pointer, to drag it by, with a menu that has more lines. Mod-/ opens the menu too. */
export const handles = (more: MoreLines): Plugin => {
  const open: (() => void)[] = [];
  return new Plugin({
    props: {
      handleKeyDown: (view, { key, metaKey, ctrlKey }) => {
        const isAsking = key === "/" && (metaKey || ctrlKey) && view.editable;
        if (isAsking) for (const act of open) act();
        return isAsking;
      },
    },
    view: (view) => {
      const handle = handleOf(view, more);
      open.push(() => {
        openMenu(handle);
      });
      const overs = (event: MouseEvent): void => {
        followPointer(handle, event);
      };
      window.addEventListener("mousemove", overs);
      return {
        update: (_view, before) => {
          if (isTouch()) followCaret(handle);
          else if (before.doc !== view.state.doc) hide(handle);
        },
        destroy: () => {
          window.removeEventListener("mousemove", overs);
          handle.button.remove();
          handle.menu.remove();
        },
      };
    },
  });
};

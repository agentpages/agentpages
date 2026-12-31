import type { Style } from "../properties/styles.js";
import { COLOURS, FONT } from "../properties/values.js";
import { STARTER_STYLES, STARTER_THEME } from "../theme/starters.js";
import type { Theme } from "../theme/theme.js";
import { addingOps } from "./adding.js";
import type { Draft } from "./draft.js";
import { classesIn } from "./layouts.js";

/** What stands for each colour and font of the starters. */
type Roles = ReadonlyMap<string, string>;

const isColour = (value: string | undefined): value is string => value !== undefined && COLOURS.allows(value);

const fontIn = ({ kinds: { slide = {} } }: Theme): string | undefined => (FONT.allows(slide["font-family"]) ? slide["font-family"] : undefined);

const slidePair = ({ kinds: { slide } }: Theme): { paper: string; ink: string } | undefined =>
  isColour(slide?.background) && isColour(slide.color) ? { paper: slide.background, ink: slide.color } : undefined;

/** What all slides of a theme have that does the work of a colour or a font of the starters. */
const OF_SLIDES: ReadonlyMap<string, (theme: Theme) => string | undefined> = new Map([
  ["paper", (theme: Theme) => slidePair(theme)?.paper],
  ["ink", (theme: Theme) => slidePair(theme)?.ink],
  ["head", fontIn],
  ["body", fontIn],
]);

interface RoleKind {
  own: Readonly<Record<string, string>>;
  other: Readonly<Record<string, string>>;
  defaults: Readonly<Record<string, string>>;
}

/** What a theme has for a colour or a font of the starters, or a literal fallback on a name clash. */
const roleOf = (theme: Theme, { name, own, other, defaults }: RoleKind & { name: string }): string | undefined => {
  if (name in own) return `var(--${name})`;
  const fromSlides = OF_SLIDES.get(name)?.(theme);
  if (fromSlides !== undefined) return fromSlides;
  return name in other ? defaults[name] : undefined;
};

const inRoles = (roles: Roles, text: string): string => text.replaceAll(/var\(--([\w-]+)\)/gu, (whole, name: string) => roles.get(name) ?? whole);

const lookIn = (roles: Roles, style: Style): Style => Object.fromEntries(Object.entries(style).map(([name, value]) => [name, inRoles(roles, value)]));

/** Those of some values by name that are not there. */
const lacking = <T>(all: Readonly<Record<string, T>>, there: object): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([name]) => !(name in there)));

const kindsLacking = ({ kinds }: Theme, roles: Roles): Theme["kinds"] =>
  Object.fromEntries(Object.entries(STARTER_THEME.kinds).filter(([kind]) => kind === "slide" || !(kind in kinds)).map(([kind, look]) => [kind, lacking(lookIn(roles, look), kind === "slide" ? (kinds.slide ?? {}) : {})]));

const textOf = (values: Record<string, string>): string[] => Object.entries(values).map(([name, value]) => `${name} ${value}`);

/** Gives the theme what a starter needs and it does not have, and the starter the names that the theme has for it. */
export const starterIn = (draft: Draft, layout: string): string => {
  const { slides, deck: { theme } } = draft.now;
  const found: [string, string | undefined][] = [
    ...Object.keys(STARTER_THEME.colors).map((name): [string, string | undefined] => [name, roleOf(theme, { name, own: theme.colors, other: theme.fonts, defaults: STARTER_THEME.colors })]),
    ...Object.keys(STARTER_THEME.fonts).map((name): [string, string | undefined] => [name, roleOf(theme, { name, own: theme.fonts, other: theme.colors, defaults: STARTER_THEME.fonts })]),
  ];
  const roles: Roles = new Map(found.map(([name, value]) => [name, value ?? `var(--${name})`]));
  const known = Object.fromEntries(found.filter(([, value]) => value !== undefined));
  const [colors, fonts] = [lacking(STARTER_THEME.colors, known), lacking(STARTER_THEME.fonts, known)];
  const there = new Set(theme.styles.map(({ name }) => name));
  const styles = [...STARTER_STYLES].filter(([name]) => classesIn(layout).has(name) && !there.has(name)).map(([name, style]) => ({ id: draft.newId(), name, style: lookIn(roles, style) }));
  draft.share(addingOps({ colors, fonts, kinds: slides.size === 0 ? kindsLacking(theme, roles) : {}, styles }));
  const added = [...textOf(colors), ...textOf(fonts)];
  if (added.length > 0) draft.notices.add(`Slides from these layouts use the colors paper, ink, accent and muted and the fonts head and body. The theme got those it did not have: ${added.join("; ")}. To give the deck its own look, set them in the theme.`);
  const own = lacking(lookIn(roles, STARTER_THEME.kinds.slide ?? {}), draft.now.deck.theme.kinds.slide ?? {});
  return inRoles(roles, layout).replace('style="', `style="${Object.entries(own).map(([name, value]) => `${name}:${value}; `).join("")}`);
};

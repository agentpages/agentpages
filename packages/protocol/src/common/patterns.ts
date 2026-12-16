export const ID_PATTERN: RegExp = /^[A-Za-z0-9_-]{1,128}$/u;

export const UUID_PATTERN: RegExp = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

/** The written form of a timestamp. Whether the day exists in its month is checked apart from it. */
export const TIMESTAMP_PATTERN: RegExp =
  /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{3}Z$/u;

/** `title`, `name` and `mimeType`: 1 to 255 characters, counted as Unicode code points. */
export const NAME_PATTERN: RegExp = /^[\s\S]{1,255}$/u;

/** `description` and `quote`: at most 1024 characters. */
export const DESCRIPTION_PATTERN: RegExp = /^[\s\S]{0,1024}$/u;

/** The `url` of a page that a view asks to show: at most 2048 characters. */
export const FRAME_URL_PATTERN: RegExp = /^[\s\S]{0,2048}$/u;

/** `body` and a text of `guides`: at most 65536 characters. */
export const BODY_PATTERN: RegExp = /^[\s\S]{0,65536}$/u;

/** Words to look for: at least one letter that is not a space. */
export const QUOTE_PATTERN: RegExp = /\S/u;

/** A `body` that says something. */
export const WRITTEN_PATTERN: RegExp = /^(?=\s*\S)[\s\S]{1,65536}$/u;

/** A type and a subtype, with any parameters. */
export const MIME_TYPE_PATTERN: RegExp = /^(?=[\s\S]{1,255}$)[^\s/;]+\/[^\s/;]+(?:;[^\r\n]*)?$/u;

/** Scheme, host with an optional wildcard, and port. Nothing that could end a directive or a header. */
export const SOURCE_PATTERN: RegExp = /^(?:https?|wss?):\/\/(?<wildcard>\*\.)?(?<host>[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)(?::\d+)?$/u;

export const VERSION_PATTERN: RegExp = /^\d+\.\d+$/u;

/** A `cursor`: printable ASCII, as the keys of a storage are. */
export const CURSOR_PATTERN: RegExp = /^[ -~]*$/u;

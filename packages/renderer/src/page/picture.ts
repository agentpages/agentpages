import type { Inspection, Printout, ViewExportParams, ViewExportResult, ViewPrintParams } from "@agentpages/protocol";
import type { Picture, Rendered } from "@agentpages/server";
import type { Task } from "../messages.js";
import { type Box, type Clip, clipOf } from "./part.js";
import type { Watch } from "./watch.js";

/** A page that is open in a browser. */
export interface OpenPage {
  /** Resolves once the page and its fonts are loaded. */
  loaded(): Promise<unknown>;
  /** Has the view make a file of the page. Resolves with nothing when it makes none. */
  export(asked: ViewExportParams): Promise<ViewExportResult | undefined>;
  /** Shows these parts of the page in turn. Resolves with what the view says of them, or with nothing when it has no parts. */
  inspect(parts: string[]): Promise<Inspection | undefined>;
  /** Shows what is this many pixels down the page. */
  scrollTo(y: number): Promise<unknown>;
  /** Shows all of a block, in a window that is made higher when it has to be, and says where it is. Nothing when there is none. */
  showBlock(id: string): Promise<Box | null>;
  /** The size the page says it has, which may be anything. */
  measure(): Promise<{ width: unknown; height: unknown }>;
  /** Lays the page out for a file. Resolves with nothing when the view lays out no sheets. */
  print(asked: ViewPrintParams): Promise<Printout | undefined>;
  /** A PNG of what the browser shows or of a part of it, or a PDF of the page. */
  capture(clip?: Clip): Promise<Pick<Picture, "data" | "size">>;
  /** A ZIP of a PNG of each sheet that the view laid out. */
  picture(printout: Printout): Promise<Pick<Picture, "data" | "size">>;
}

type Place = Pick<Task, "y" | "block">;

/** Shows what the picture is of, and says where it is when it is a block. */
const arrive = async (page: OpenPage, { y, block }: Place): Promise<Box | null> => {
  if (block !== undefined) return page.showBlock(block.id);
  await page.scrollTo(y);
  return null;
};

interface Settled extends Pick<Picture, "inspection" | "printout"> {
  settled: boolean;
  made?: ViewExportResult;
}

/** A view answers once it has drawn all of its parts, so there is nothing else to wait for. */
const inspected = async (page: OpenPage, parts: string[]): Promise<Settled> => {
  await page.loaded();
  const inspection = await page.inspect(parts);
  return { settled: true, ...(inspection && { inspection }) };
};

const isMissing = (inspection: Inspection | undefined, part: string | undefined): inspection is Inspection =>
  inspection !== undefined && (inspection.parts.length === 0 || (part !== undefined && inspection.reports.length === 0));

/** A view that makes a file answers once it has made it. */
const exported = async (page: OpenPage, asked: ViewExportParams): Promise<Settled> => {
  await page.loaded();
  const inspection = await page.inspect(asked.part === undefined ? [] : [asked.part]);
  if (isMissing(inspection, asked.part)) return { settled: true, inspection };
  const made = await page.export(asked);
  return { settled: true, ...(made && { made }) };
};

const settled = async (page: OpenPage, { quiet, ...place }: Pick<Watch, "quiet"> & Place): Promise<Settled> => {
  await quiet();
  await page.loaded();
  await arrive(page, place);
  await quiet();
  return { settled: true };
};

/** A view that lays the page out answers once all of it is drawn. A page whose view does not is waited for as any other. */
const laidOut = async (page: OpenPage, { print, ...waiting }: { print: ViewPrintParams } & Pick<Watch, "quiet"> & Place): Promise<Settled> => {
  await page.loaded();
  const printout = await page.print(print);
  return printout === undefined ? settled(page, waiting) : { settled: true, printout };
};

const late = (ms: number): Promise<Settled> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms, { settled: false });
  });

const countOf = (value: unknown): number => (Number.isSafeInteger(value) ? Math.max(Number(value), 0) : 0);

interface Taking extends Omit<Task, "address" | "theme"> {
  watch: Watch;
}

type Taken = Extract<Rendered, { kind: "picture" | "no-block" }>;

const isPictured = (print: Task["print"], printout: Printout | undefined): printout is Printout => print !== true && print?.as === "png" && printout !== undefined;

const take = async (page: OpenPage, { viewport, y, block, print, export: format, printout, made }: Pick<Taking, "viewport" | "y" | "block" | "print" | "export"> & Pick<Settled, "printout" | "made">): Promise<Pick<Picture, "data" | "size"> | null> => {
  if (made !== undefined) return { data: made.blob, size: viewport };
  if (format !== undefined) return { data: "", size: viewport };
  if (isPictured(print, printout)) return page.picture(printout);
  if (block === undefined) {
    await page.scrollTo(y);
    return page.capture();
  }
  const box = await page.showBlock(block.id);
  return box === null ? null : page.capture(clipOf(box, { crop: block.crop, window: viewport }));
};

const shown = (page: OpenPage, { watch: { quiet }, inspect, print, export: format, ...place }: Omit<Taking, "settleTimeoutMs" | "viewport">): Promise<Settled> => {
  if (inspect !== undefined) return inspected(page, inspect);
  if (format !== undefined) return exported(page, format);
  return print === undefined || print === true ? settled(page, { quiet, ...place }) : laidOut(page, { print, quiet, ...place });
};

const needsView = ({ inspect, print, export: format }: Pick<Taking, "inspect" | "print" | "export">): boolean =>
  inspect !== undefined || format !== undefined || (print !== undefined && print !== true && (print.as === "png" || print.part !== undefined));

/**
 * Takes a picture of a page, or of a block of it, or prints it, once it has settled, or when it has not settled in time.
 * There is none when the view did not show the parts to inspect, lay out or export in time.
 */
export const takePicture = async (page: OpenPage, { settleTimeoutMs, viewport, ...asked }: Taking): Promise<Taken | undefined> => {
  const { made, ...outcome } = await Promise.race([shown(page, asked), late(settleTimeoutMs)]);
  if (needsView(asked) && !outcome.settled) return undefined;
  const taken = await take(page, { viewport, ...asked, ...(outcome.printout && { printout: outcome.printout }), ...(made && { made }) });
  if (taken === null) return { kind: "no-block" };
  const { width, height } = await page.measure();
  const losses = made && { losses: made.losses };
  return { kind: "picture", picture: { ...taken, ...outcome, ...losses, page: { width: countOf(width), height: countOf(height) }, ...asked.watch.collected() } };
};

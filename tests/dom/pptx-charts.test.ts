import type { SlideElement } from "@agentpages/deck";
import { assert, beforeEach, expect, test } from "vitest";
import { all, attr, one, order, xml } from "../support/pptx-xml.ts";
import { label, render, setup } from "../support/pptx-layout.ts";

beforeEach(setup);

const CSV = "Day,Sun,Rain\nMon,2,4\nTue,3,5";

const exported = async (attributes: SlideElement["attributes"], csv = CSV) => {
  const { notices, zip } = await render([{ ...label, kind: "chart", attributes }], new Map([["label", { csv }]]));
  return { losses: notices.map(({ loss }) => loss), parts: await Promise.all(zip.file(/^ppt\/charts\/chart.*\.xml$/u).map(({ name }) => xml(zip, name))) };
};

const only = async (attributes: SlideElement["attributes"]): Promise<Document> => {
  const { losses, parts: [chart] } = await exported(attributes);
  assert(chart);
  expect(losses).toStrictEqual([]);
  return chart;
};

test("[SLIDE-44] a chart that says nothing of itself has bars side by side, both axes, and no title, labels or range", async () => {
  const chart = await only({});

  expect(order(one(chart, "barChart"))).toBe("barDir grouping ser ser axId axId");
  expect(attr(one(chart, "grouping"), "val")).toBe("clustered");
  expect(all(chart, "delete").map((axis) => attr(axis, "val"))).toStrictEqual(["false", "false"]);
  expect(order(one(chart, "chart"))).toBe("autoTitleDeleted plotArea legend");
  expect(all(chart, "scaling").map(order)).toStrictEqual(["orientation", "orientation"]);
});

test("[SLIDE-44] a chart keeps its title, range, stack and labels, and leaves out the axis that it hides", async () => {
  const chart = await only({ title: "Weather", range: [0, 20], stacked: true, labels: true, axis: false });

  expect(one(chart, "title").textContent).toBe("Weather");
  expect(["min", "max", "grouping", "showVal"].map((name) => attr(one(chart, name), "val"))).toStrictEqual(["0", "20", "stacked", "1"]);
  expect(all(chart, "delete").map((axis) => attr(axis, "val"))).toStrictEqual(["false", "true"]);
});

test("[SLIDE-44] a chart without numbers is left out and reported", async () => {
  const { losses, parts } = await exported({}, "Day,Sun\nMon,none");

  expect([losses, parts]).toStrictEqual([["Could not export chart"], []]);
});

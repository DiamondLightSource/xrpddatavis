import { describe, expect, it } from "vitest";
import { summary } from "./test/fixtures";
import { groupByFilenumber } from "./groupPlots";

describe("groupByFilenumber", () => {
  it("groups plots sharing a file number where the first one falls, leaving singles alone", () => {
    const plots = [
      summary("a", { filenumber: 5 }),
      summary("b", { filenumber: 7 }),
      summary("c", { filenumber: null }),
      summary("d", { filenumber: 5 }),
    ];
    const entries = groupByFilenumber(plots).map((e) =>
      e.kind === "plot" ? e.plot.id : `#${e.filenumber}:${e.plots.map((p) => p.id).join("")}`,
    );
    expect(entries).toEqual(["#5:ad", "b", "c"]);
  });

  it("never groups plots without a file number", () => {
    const entries = groupByFilenumber([summary("a"), summary("b")]);
    expect(entries.map((e) => e.kind)).toEqual(["plot", "plot"]);
  });
});

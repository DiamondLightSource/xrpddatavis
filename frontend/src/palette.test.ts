import { describe, expect, it } from "vitest";
import { PALETTE, seriesColour } from "./palette";

describe("seriesColour", () => {
  it("picks the slot for the colour index", () => {
    expect(seriesColour(0)).toBe(PALETTE[0]);
    expect(seriesColour(3)).toBe(PALETTE[3]);
  });

  it("wraps past the last slot", () => {
    expect(seriesColour(PALETTE.length + 1)).toBe(PALETTE[1]);
  });
});

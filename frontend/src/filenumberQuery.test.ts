import { describe, expect, it } from "vitest";
import { parseFilenumberQuery } from "./filenumberQuery";

const matching = (text: string, numbers: (number | null)[]) => {
  const { match } = parseFilenumberQuery(text);
  return match ? numbers.filter((n) => match(n)) : numbers;
};

describe("parseFilenumberQuery", () => {
  it("does not filter on an empty query", () => {
    expect(parseFilenumberQuery("  ")).toEqual({ match: null, valid: true });
  });

  it("matches single numbers, lists and ranges", () => {
    const all = [1, 2, 3, 4, 5, 8, 10, 12, null];
    expect(matching("3", all)).toEqual([3]);
    expect(matching("1, 4 8", all)).toEqual([1, 4, 8]);
    expect(matching("2-4", all)).toEqual([2, 3, 4]);
    expect(matching("2 - 4", all)).toEqual([2, 3, 4]);
    expect(matching("2..4", all)).toEqual([2, 3, 4]);
    expect(matching("4-2", all)).toEqual([2, 3, 4]);
    expect(matching("10-", all)).toEqual([10, 12]);
    expect(matching("-2", all)).toEqual([1, 2]);
    expect(matching("1-2, 10-", all)).toEqual([1, 2, 10, 12]);
  });

  it("flags unreadable text and matches nothing", () => {
    for (const text of ["abc", "1-2-3", "-", "3x"]) {
      const parsed = parseFilenumberQuery(text);
      expect(parsed.valid, text).toBe(false);
      expect(parsed.match?.(3), text).toBe(false);
    }
  });
});

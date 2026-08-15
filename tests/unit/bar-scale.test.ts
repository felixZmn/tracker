import { describe, expect, it } from "vitest";
import {
  barHeightRatio,
  barScaleTicks,
  ceilToNiceMinor,
  maxMinorFromStrings,
} from "@/src/lib/bar-scale";

describe("ceilToNiceMinor", () => {
  it("rounds up to 1, 2, or 5 times a power of ten", () => {
    expect(ceilToNiceMinor(1n)).toBe(1n);
    expect(ceilToNiceMinor(3n)).toBe(5n);
    expect(ceilToNiceMinor(40n)).toBe(50n);
    expect(ceilToNiceMinor(51n)).toBe(100n);
    expect(ceilToNiceMinor(100n)).toBe(100n);
  });
});

describe("barScaleTicks", () => {
  it("returns no ticks when there is nothing to scale", () => {
    expect(barScaleTicks(0n)).toEqual([]);
  });

  it("labels intermediate round amounts and not the peak", () => {
    const max = 10_000n;
    const ticks = barScaleTicks(max);
    expect(ticks).toEqual([5_000n]);
    expect(ticks).not.toContain(max);
  });

  it("has no guide when the only round tick would be the peak", () => {
    expect(barScaleTicks(1n)).toEqual([]);
  });
});

describe("barHeightRatio", () => {
  it("maps the peak to full height", () => {
    expect(barHeightRatio(80n, 80n)).toBe(1);
    expect(barHeightRatio(40n, 80n)).toBe(0.5);
    expect(barHeightRatio(0n, 80n)).toBe(0);
  });
});

describe("maxMinorFromStrings", () => {
  it("takes the largest valid minor-unit string", () => {
    expect(maxMinorFromStrings(["100", "250", "80"])).toBe(250n);
    expect(maxMinorFromStrings(["0", "nope"])).toBe(0n);
  });
});

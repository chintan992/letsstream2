import { describe, expect, it } from "vitest";
import { clampResumeTime } from "@/utils/playback";

describe("clampResumeTime", () => {
  it("returns 0 for a missing, zero or negative position", () => {
    expect(clampResumeTime(0, 600)).toBe(0);
    expect(clampResumeTime(-30, 600)).toBe(0);
    expect(clampResumeTime(Number.NaN, 600)).toBe(0);
  });

  it("keeps a valid position untouched", () => {
    expect(clampResumeTime(120, 600)).toBe(120);
  });

  it("seeks to the position when the duration is not known yet", () => {
    expect(clampResumeTime(120, 0)).toBe(120);
    expect(clampResumeTime(120, Number.NaN)).toBe(120);
  });

  it("clamps a stale position past the end to 2s before it", () => {
    expect(clampResumeTime(900, 600)).toBe(598);
  });
});

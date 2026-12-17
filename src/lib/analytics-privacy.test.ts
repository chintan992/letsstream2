import { describe, expect, it } from "vitest";
import {
  hasSensitiveAnalyticsData,
  sanitizeAnalyticsParams,
} from "./analytics-privacy";

describe("sanitizeAnalyticsParams", () => {
  it("drops the email address that sign-in used to send", () => {
    const clean = sanitizeAnalyticsParams({
      method: "email",
      email: "someone@example.com",
    });
    expect(clean).toEqual({ method: "email" });
  });

  it("drops credentials and tokens under any casing/spelling", () => {
    const clean = sanitizeAnalyticsParams({
      password: "hunter2",
      accessToken: "abc",
      refresh_token: "def",
      apiKey: "ghi",
      Authorization: "Bearer x",
      secret: "jkl",
      method: "google",
    });
    expect(clean).toEqual({ method: "google" });
  });

  it("drops an address smuggled into a non-obvious parameter", () => {
    const clean = sanitizeAnalyticsParams({
      description: "signed in as someone@example.com",
      label: "login",
    });
    expect(clean).toEqual({ label: "login" });
  });

  it("keeps ordinary media and navigation parameters", () => {
    const params = {
      media_type: "movie",
      media_id: "603",
      title: "The Matrix",
      duration: 8160,
      success: true,
    };
    expect(sanitizeAnalyticsParams(params)).toEqual(params);
  });

  it("passes through undefined", () => {
    expect(sanitizeAnalyticsParams(undefined)).toBeUndefined();
  });
});

describe("hasSensitiveAnalyticsData", () => {
  it("flags a queued event from before the sanitisation existed", () => {
    expect(
      hasSensitiveAnalyticsData({
        params: { method: "email", email: "someone@example.com" },
      })
    ).toBe(true);
  });

  it("flags an address hidden in a value", () => {
    expect(hasSensitiveAnalyticsData({ params: { note: "a@b.co" } })).toBe(
      true
    );
  });

  it("lets clean events through", () => {
    expect(hasSensitiveAnalyticsData({ params: { method: "email" } })).toBe(
      false
    );
    expect(hasSensitiveAnalyticsData({})).toBe(false);
  });
});

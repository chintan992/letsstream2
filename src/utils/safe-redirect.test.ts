import { describe, expect, it } from "vitest";
import { sanitizeRedirectPath } from "./safe-redirect";

const ORIGIN = "https://letsstream.example";

describe("sanitizeRedirectPath", () => {
  it("keeps a same-origin path and its query string", () => {
    expect(sanitizeRedirectPath("/watch/movie/42?t=10", ORIGIN)).toBe(
      "/watch/movie/42?t=10"
    );
  });

  it("falls back for non-string, empty or non-absolute values", () => {
    for (const value of [undefined, null, 42, {}, "", "watch"]) {
      expect(sanitizeRedirectPath(value, ORIGIN)).toBe("/");
    }
  });

  it("rejects absolute URLs and protocol-relative URLs", () => {
    for (const value of [
      "https://evil.example",
      "http://evil.example/path",
      "//evil.example",
      "///evil.example",
    ]) {
      expect(sanitizeRedirectPath(value, ORIGIN)).toBe("/");
    }
  });

  it("rejects backslash tricks", () => {
    expect(sanitizeRedirectPath("/\\evil.example", ORIGIN)).toBe("/");
  });

  it("rejects control characters that WHATWG URL parsing would collapse", () => {
    // `new URL("/\t/evil.example", origin)` resolves to https://evil.example/,
    // which the previous /^\/(?!\/|\\)/ regex accepted.
    expect(sanitizeRedirectPath("/\t/evil.example", ORIGIN)).toBe("/");
    expect(sanitizeRedirectPath("/\n/evil.example", ORIGIN)).toBe("/");
    expect(sanitizeRedirectPath("/\r/evil.example", ORIGIN)).toBe("/");
  });

  it("rejects dangerous schemes", () => {
    expect(sanitizeRedirectPath("javascript:alert(1)", ORIGIN)).toBe("/");
    expect(sanitizeRedirectPath("data:text/html,<script>", ORIGIN)).toBe("/");
  });

  it("keeps the hash but never the credentials of a different origin", () => {
    expect(sanitizeRedirectPath("/profile#tab", ORIGIN)).toBe("/profile#tab");
    expect(sanitizeRedirectPath("//user:pw@evil.example/", ORIGIN)).toBe("/");
  });
});

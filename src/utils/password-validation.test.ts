import { describe, expect, it } from "vitest";
import { getStrengthLabel, validatePassword } from "./password-validation";
import { formatAuthError } from "./auth-errors";

describe("validatePassword", () => {
  it("accepts a password meeting every requirement", () => {
    const result = validatePassword("Str0ng!Passw0rd");
    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.strength).toBe("strong");
  });

  it("requires more than Firebase's 6-character floor", () => {
    // Firebase itself accepts 6 characters; the app's policy does not. Keeping
    // these in sync is what E51 was about.
    expect(validatePassword("Aa1!aa").isValid).toBe(false);
    expect(validatePassword("Aa1!aaa").isValid).toBe(false);
    expect(validatePassword("Aa1!aaaa").isValid).toBe(true);
  });

  it("names each missing character class", () => {
    expect(validatePassword("alllowercase1!").errors).toEqual([
      "Password must contain at least one uppercase letter",
    ]);
    expect(validatePassword("ALLUPPERCASE1!").errors).toEqual([
      "Password must contain at least one lowercase letter",
    ]);
    expect(validatePassword("NoNumbers!!").errors).toEqual([
      "Password must contain at least one number",
    ]);
    expect(validatePassword("NoSpecials123").errors).toEqual([
      "Password must contain at least one special character",
    ]);
  });

  it("reports strength independently of validity", () => {
    expect(validatePassword("short").strength).toBe("weak");
    expect(getStrengthLabel(validatePassword("short").strength)).toBe("Weak");
  });
});

describe("password error copy", () => {
  it("states the same rule the validator enforces", () => {
    const weakPassword = formatAuthError("auth/weak-password");
    const serverPolicy = formatAuthError(
      "auth/password-does-not-meet-requirements"
    );

    for (const copy of [weakPassword, serverPolicy]) {
      expect(copy.suggestion).toContain("8 characters");
      expect(copy.suggestion).not.toContain("6 characters");
    }
  });
});

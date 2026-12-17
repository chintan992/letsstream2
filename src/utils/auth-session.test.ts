import { describe, expect, it, vi } from "vitest";
import {
  ACTIVITY_WRITE_INTERVAL_MS,
  DEFAULT_SESSION_IDLE_DAYS,
  SESSION_ACTIVITY_KEY,
  clearLastActivity,
  idleTimeoutMs,
  isSessionExpired,
  parseIdleTimeoutDays,
  readLastActivity,
  writeLastActivity,
} from "./auth-session";

const DAY = 24 * 60 * 60 * 1000;

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    map,
  };
}

describe("parseIdleTimeoutDays", () => {
  it("defaults when unset", () => {
    expect(parseIdleTimeoutDays(undefined)).toBe(DEFAULT_SESSION_IDLE_DAYS);
  });

  it("accepts a positive number or numeric string", () => {
    expect(parseIdleTimeoutDays("7")).toBe(7);
    expect(parseIdleTimeoutDays(1.5)).toBe(1.5);
  });

  it("disables on 0, negatives and garbage instead of locking users out", () => {
    expect(parseIdleTimeoutDays("0")).toBe(0);
    expect(parseIdleTimeoutDays("-3")).toBe(0);
    expect(parseIdleTimeoutDays("soon")).toBe(DEFAULT_SESSION_IDLE_DAYS);
  });
});

describe("isSessionExpired", () => {
  const timeout = idleTimeoutMs(1);

  it("never expires when the policy is disabled", () => {
    expect(isSessionExpired(Date.now() - 10 * DAY, Date.now(), 0)).toBe(false);
  });

  it("does not treat a missing marker as expiry", () => {
    expect(isSessionExpired(null, Date.now(), timeout)).toBe(false);
  });

  it("expires only once the window has elapsed", () => {
    const now = Date.now();
    expect(isSessionExpired(now - timeout + 1000, now, timeout)).toBe(false);
    expect(isSessionExpired(now - timeout - 1000, now, timeout)).toBe(true);
  });

  it("ignores a corrupted marker", () => {
    expect(isSessionExpired(Number.NaN, Date.now(), timeout)).toBe(false);
  });
});

describe("activity marker storage", () => {
  it("round-trips a timestamp and clears it", () => {
    const storage = memoryStorage();
    writeLastActivity(1234, storage);
    expect(storage.map.get(SESSION_ACTIVITY_KEY)).toBe("1234");
    expect(readLastActivity(storage)).toBe(1234);
    clearLastActivity(storage);
    expect(readLastActivity(storage)).toBeNull();
  });

  it("survives a storage that throws (private mode / quota)", () => {
    const broken = {
      getItem: vi.fn(() => {
        throw new Error("blocked");
      }),
      setItem: vi.fn(() => {
        throw new Error("blocked");
      }),
      removeItem: vi.fn(() => {
        throw new Error("blocked");
      }),
    };

    expect(() => writeLastActivity(Date.now(), broken)).not.toThrow();
    expect(readLastActivity(broken)).toBeNull();
    expect(() => clearLastActivity(broken)).not.toThrow();
  });

  it("treats a corrupt marker as absent", () => {
    const storage = memoryStorage();
    storage.map.set(SESSION_ACTIVITY_KEY, "not-a-number");
    expect(readLastActivity(storage)).toBeNull();
  });

  it("throttles activity writes to once a minute", () => {
    expect(ACTIVITY_WRITE_INTERVAL_MS).toBe(60_000);
  });
});

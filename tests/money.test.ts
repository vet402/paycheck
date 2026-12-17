import { describe, expect, it } from "vitest";
import { formatAtomic, formatUtc, parseHumanAmount } from "../src/money";

describe("parseHumanAmount", () => {
  it("converts whole and decimal amounts using token decimals", () => {
    expect(parseHumanAmount("1", 6)).toEqual({ ok: true, atomic: 1_000_000n });
    expect(parseHumanAmount("1.5", 6)).toEqual({ ok: true, atomic: 1_500_000n });
    expect(parseHumanAmount("0.000001", 6)).toEqual({ ok: true, atomic: 1n });
    expect(parseHumanAmount("1.0", 18)).toEqual({ ok: true, atomic: 10n ** 18n });
  });

  it("rejects zero, extra decimals, and words", () => {
    expect(parseHumanAmount("0", 6).ok).toBe(false);
    expect(parseHumanAmount("0.0000001", 6).ok).toBe(false);
    expect(parseHumanAmount("ten", 6).ok).toBe(false);
  });

  it("round-trips an atomic amount", () => {
    expect(parseHumanAmount(formatAtomic(262_521_162n, 6), 6)).toEqual({
      ok: true,
      atomic: 262_521_162n,
    });
  });
});

describe("formatUtc", () => {
  it("formats the sample Celo block time in UTC", () => {
    expect(formatUtc(1_797_486_068)).toBe("2026-12-17 05:41 UTC");
  });
});

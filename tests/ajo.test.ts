import { describe, expect, it } from "vitest";
import {
  createCircle,
  decodeCircle,
  encodeCircle,
  loadChecks,
  memberCheckRequest,
  pickMemberResult,
  saveCheck,
  type StorageLike,
} from "../src/ajo";

function memory(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const draft = {
  name: "December market",
  amount: "5",
  token: "cUSD" as const,
  chain: "celo" as const,
  collector: "0xA52975c87fdbbb18279baa5e30efca4e407bff12",
  names: "Ada\nBola\nÀjà",
};

describe("ajo circle links", () => {
  it("round-trips a circle through the URL code", () => {
    const made = createCircle(draft);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const again = decodeCircle(encodeCircle(made.circle));
    expect(again).toEqual({
      ...made.circle,
      collector: draft.collector.toLowerCase(),
    });
  });

  it("rejects USDT on Base", () => {
    const made = createCircle({ ...draft, chain: "base", token: "USDT" });
    expect(made.ok).toBe(false);
  });

  it("remembers a member check in storage", () => {
    const made = createCircle(draft);
    if (!made.ok) throw new Error("circle");
    const code = encodeCircle(made.circle);
    const storage = memory();
    saveCheck(storage, code, "Àjà", {
      tx: "0x" + "ab".repeat(32),
      kind: "PAID",
      reasons: ["The transaction is confirmed."],
      at: "2026-12-17T05:41:00.000Z",
    });
    expect(loadChecks(storage, code)["Àjà"]?.kind).toBe("PAID");
  });

  it("rejects a broken code", () => {
    expect(decodeCircle("not-a-circle")).toBeNull();
  });

  it("builds a member check request from a circle", () => {
    const made = createCircle(draft);
    if (!made.ok) throw new Error("circle");
    expect(memberCheckRequest(made.circle, "0x" + "cd".repeat(32))).toEqual({
      txInput: "0x" + "cd".repeat(32),
      recipient: draft.collector.toLowerCase(),
      expectedAmount: "5",
      token: "cUSD",
      network: "celo",
    });
  });

  it("ignores broken saved checks in storage", () => {
    const made = createCircle(draft);
    if (!made.ok) throw new Error("circle");
    const code = encodeCircle(made.circle);
    const storage = memory();
    storage.setItem(
      `paycheck:circle:${code}`,
      JSON.stringify({ Ada: { tx: "0xab", kind: "PAID", reasons: "not-an-array", at: "x" } }),
    );
    expect(loadChecks(storage, code)).toEqual({});
  });

  it("hides a saved result while a new check has not come back", () => {
    const memory = new Map<string, string | null>([["ada", null]]);
    expect(pickMemberResult(memory, "ada", "PAID")).toBeNull();
    expect(pickMemberResult(new Map(), "bola", "PAID")).toBe("PAID");
  });
});

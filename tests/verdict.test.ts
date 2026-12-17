import { describe, expect, it } from "vitest";
import { TOKENS } from "../src/tokens";
import type { ChainRead, Transfer, VetProof } from "../src/types";
import { decide, type DecideInput } from "../src/verdict";

const usdc = TOKENS.celo.USDC!;
const recipient = "0x" + "ab".repeat(20);
const sender = "0x" + "cd".repeat(20);
const hash = "0x" + "ef".repeat(32);
const amount = 1_000_000n;

function transfer(over: Partial<Transfer> = {}): Transfer {
  return {
    token: usdc.address.toLowerCase(),
    from: sender,
    to: recipient,
    amount,
    ...over,
  };
}

function mined(transfers: Transfer[], timestamp: number | null = 1_797_486_068): ChainRead {
  return { ok: true, state: "mined", status: "success", transfers, timestamp };
}

function proof(over: Partial<Extract<VetProof, { ok: true }>> = {}): VetProof {
  return {
    ok: true,
    found: true,
    status: "confirmed",
    network: "eip155:42220",
    tx: hash,
    from: sender,
    to: recipient,
    asset: usdc.address,
    amount,
    explorer: `https://celoscan.io/tx/${hash}`,
    ...over,
  };
}

function input(over: Partial<DecideInput> = {}): DecideInput {
  return {
    chain: "celo",
    token: "USDC",
    recipient,
    expectedAtomic: amount,
    hash,
    vet: proof(),
    chainRead: mined([transfer()]),
    ...over,
  };
}

describe("decide", () => {
  it("says PAID when both sources agree on the official token, address, and amount", () => {
    const verdict = decide(input());
    expect(verdict.kind).toBe("PAID");
    expect(verdict.reasons).toContain("The token is the official USDC contract.");
    expect(verdict.reasons).toContain("It was sent to your address.");
    expect(verdict.reasons).toContain("The amount is at least what you expected.");
    expect(verdict.reasons).toContain("It happened at 2026-12-17 05:41 UTC.");
  });

  it("says PAID when the payment is larger than expected", () => {
    expect(decide(input({ expectedAtomic: amount - 1n })).kind).toBe("PAID");
  });

  it("says NOT PAID for a different receiving address", () => {
    const verdict = decide(input({ recipient: "0x" + "12".repeat(20) }));
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons).toContain("It was sent to a different address.");
  });

  it("says NOT PAID when the amount is short", () => {
    const verdict = decide(input({ expectedAtomic: amount + 1n }));
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons).toContain("The amount is less than what you expected.");
  });

  it("says NOT PAID for a look-alike token both sources agree on", () => {
    const fake = "0x" + "99".repeat(20);
    const verdict = decide(
      input({
        vet: proof({ asset: fake }),
        chainRead: mined([transfer({ token: fake })]),
      }),
    );
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons).toContain("The token is not the official USDC contract.");
  });

  it("says CHECK AGAIN and never PAID when the sources disagree", () => {
    const verdict = decide(input({ chainRead: mined([transfer({ amount: amount + 1n })]) }));
    expect(verdict.kind).toBe("CHECK AGAIN");
    expect(verdict.reasons.join(" ")).toContain("not marked paid");
  });

  it("says the chain did not answer, which is not not-paid", () => {
    const verdict = decide(input({ chainRead: { ok: false, error: "unreachable" } }));
    expect(verdict.kind).toBe("CHECK AGAIN");
    expect(verdict.reasons[0]).toContain("Could not check");
    expect(verdict.reasons[0]).toContain("not marked not paid");
  });

  it("says the transaction is not confirmed yet when it is still pending", () => {
    const verdict = decide(
      input({
        chainRead: { ok: true, state: "pending" },
        vet: proof({ found: false, status: "not_found", from: null, to: null, asset: null, amount: null }),
      }),
    );
    expect(verdict.kind).toBe("CHECK AGAIN");
    expect(verdict.reasons[0]).toContain("not confirmed yet");
  });

  it("says NOT PAID when both sources say the transaction failed", () => {
    const verdict = decide(
      input({
        chainRead: { ok: true, state: "mined", status: "failed", transfers: [], timestamp: null },
        vet: proof({ status: "failed", amount: null, asset: null, to: null, from: null }),
      }),
    );
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons).toEqual(["The transaction failed."]);
  });
});

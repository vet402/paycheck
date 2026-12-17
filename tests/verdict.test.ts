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
        lookAlikeContract: fake,
      }),
    );
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons.join(" ")).toContain(
      "A token named USDC reached your address, but it is not the official USDC contract.",
    );
    expect(verdict.reasons.join(" ")).toContain("0x9999…9999");
    expect(verdict.reasons).toContain("It was sent to your address.");
    expect(verdict.reasons).not.toContain("It was sent to a different address.");
    expect(verdict.reasons).not.toContain("The token is the official USDC contract.");
  });

  it("does not claim official USDC when only a same-symbol look-alike reached the recipient", () => {
    const lookAlike = "0x2a3684e9dc20b857375ea04235f2f7edbe818fa7";
    const verdict = decide(
      input({
        recipient: "0xcd1d049abdff6d1781d419ca7a897c389f2440e5",
        expectedAtomic: 300_000n,
        vet: proof({ from: null, to: null, asset: null, amount: null }),
        chainRead: mined([
          transfer({
            token: lookAlike,
            to: "0xcd1d049abdff6d1781d419ca7a897c389f2440e5",
            amount: 311_546n,
          }),
        ]),
        lookAlikeContract: lookAlike,
      }),
    );
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons.join(" ")).toContain("0x2a36…8fa7");
    expect(verdict.reasons).not.toContain("The token is the official USDC contract.");
    expect(verdict.reasons).not.toContain("It was sent to a different address.");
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

  it("says NOT PAID when the receipt failed even if the payment reader says confirmed", () => {
    const verdict = decide(
      input({
        chainRead: { ok: true, state: "mined", status: "failed", transfers: [transfer()], timestamp: null },
      }),
    );
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons).toEqual(["The transaction failed."]);
  });

  it("says NOT PAID when the payment reader says failed even if the receipt succeeded", () => {
    const verdict = decide(
      input({
        vet: proof({ status: "failed" }),
      }),
    );
    expect(verdict.kind).toBe("NOT PAID");
    expect(verdict.reasons).toEqual(["The transaction failed."]);
  });

  it("sums official-token credits to the receiving address and ignores other logs", () => {
    const other = "0x" + "99".repeat(20);
    const verdict = decide(
      input({
        expectedAtomic: 1_000n,
        vet: proof({ from: null, to: null, asset: null, amount: null }),
        chainRead: mined([
          transfer({ to: other, amount: 5_000n }),
          transfer({ token: "0x" + "77".repeat(20), amount: 9_000n }),
          transfer({ amount: 600n }),
          transfer({ amount: 500n }),
        ]),
      }),
    );
    expect(verdict.kind).toBe("PAID");
    expect(verdict.reasons).toContain("It was sent to your address.");
    expect(verdict.reasons).toContain("The amount is at least what you expected.");
  });

  it("says the fee-abstracted Celo USDC payment was paid to the recipient", () => {
    const paid = decide(
      input({
        recipient: "0xCD437749e43a154c07f3553504c68fbfd56B8778",
        expectedAtomic: 1_000n,
        hash: feeAbstractedHash,
        vet: proof({
          tx: feeAbstractedHash,
          from: feePayer,
          to: "0x0000000000000000000000000000000000000000",
          asset: usdc.address,
          amount: 3_049n,
          explorer: `https://celoscan.io/tx/${feeAbstractedHash}`,
        }),
        chainRead: mined(feeAbstractedTransfers()),
      }),
    );
    expect(paid.kind).toBe("PAID");
    expect(paid.reasons).toContain("It was sent to your address.");

    const unpaid = decide(
      input({
        recipient: "0x1111111111111111111111111111111111111111",
        expectedAtomic: 1_000n,
        hash: feeAbstractedHash,
        vet: proof({
          tx: feeAbstractedHash,
          from: null,
          to: null,
          asset: null,
          amount: null,
          explorer: `https://celoscan.io/tx/${feeAbstractedHash}`,
        }),
        chainRead: mined(feeAbstractedTransfers()),
      }),
    );
    expect(unpaid.kind).toBe("NOT PAID");
    expect(unpaid.reasons).toContain("It was sent to a different address.");
  });
});

const feeAbstractedHash = "0x63233a545945544f827d05002a7e57b06ebe4e5e6016353e9e63d43e385874b2";
const feePayer = "0xe80957908ba3f602d26a448311db9d4b9b7eb3de";
const feeRecipient = "0xcd437749e43a154c07f3553504c68fbfd56b8778";

function feeAbstractedTransfers(): Transfer[] {
  const usdt = "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e";
  const zero = "0x0000000000000000000000000000000000000000";
  const feeSink = "0x4200000000000000000000000000000000000011";
  return [
    { token: usdc.address.toLowerCase(), from: feePayer, to: zero, amount: 3_049n },
    { token: usdt, from: "0xfb4863fc2fe52a8131696e4a3a86676cff40a806", to: feePayer, amount: 4_788n },
    { token: usdc.address.toLowerCase(), from: zero, to: feePayer, amount: 3_049n },
    { token: usdc.address.toLowerCase(), from: feePayer, to: feeSink, amount: 0n },
    { token: usdc.address.toLowerCase(), from: feePayer, to: feeRecipient, amount: 2_476n },
  ];
}

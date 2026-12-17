import { describe, expect, it } from "vitest";
import { createCircle, memberCheckRequest, type Circle } from "../src/ajo";
import { checkPayment, type CheckDeps } from "../src/check";
import {
  feeAbstractedHash,
  feeAbstractedTransfers,
  feePayer,
  feeRecipient,
} from "./fixtures/feeAbstracted";
import { TOKENS } from "../src/tokens";
import type { ChainRead, VetProof } from "../src/types";

const TX = feeAbstractedHash;

function marketCircle(): Circle {
  const made = createCircle({
    name: "Market ajo",
    amount: "0.001",
    token: "USDC",
    chain: "celo",
    collector: feeRecipient,
    names: "Ada\nBayo\nChi",
  });
  if (!made.ok) throw new Error("circle");
  return made.circle;
}

describe("ajo board check path", () => {
  it("maps circle fields the same way the board submit handler does", () => {
    const circle = marketCircle();
    expect(memberCheckRequest(circle, TX)).toEqual({
      txInput: TX,
      recipient: feeRecipient,
      expectedAmount: "0.001",
      token: "USDC",
      network: "celo",
    });
  });

  it("says PAID for the fee-abstracted tx with injected reads", async () => {
    const circle = marketCircle();
    const usdc = TOKENS.celo.USDC!;
    const deps: CheckDeps = {
      readChain: async () =>
        ({
          ok: true,
          state: "mined",
          status: "success",
          timestamp: 1_797_486_068,
          transfers: feeAbstractedTransfers(),
        }) satisfies ChainRead,
      prove: async () =>
        ({
          ok: true,
          found: true,
          status: "confirmed",
          network: "eip155:42220",
          tx: feeAbstractedHash,
          from: feePayer,
          to: feeRecipient,
          asset: usdc.address,
          amount: 2_476n,
          explorer: `https://celoscan.io/tx/${feeAbstractedHash}`,
        }) satisfies VetProof,
    };
    const result = await checkPayment(memberCheckRequest(circle, TX), deps);
    const kind = result.type === "verdict" ? result.verdict.kind : result.message;
    expect(kind).toBe("PAID");
  });

  it("checks the real fee-abstracted tx on Celo like the board", async () => {
    const result = await checkPayment(memberCheckRequest(marketCircle(), TX));
    const kind = result.type === "verdict" ? result.verdict.kind : result.message;
    expect(["PAID", "CHECK AGAIN"]).toContain(kind);
  }, 90_000);
});
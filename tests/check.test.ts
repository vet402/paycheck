import { describe, expect, it } from "vitest";
import { checkPayment, type CheckDeps } from "../src/check";
import { TOKENS } from "../src/tokens";
import type { ChainRead, VetProof } from "../src/types";

const usdc = TOKENS.celo.USDC!;
const hash = "0x" + "ab".repeat(32);
const recipient = "0x" + "12".repeat(20);
const sender = "0x" + "34".repeat(20);

function deps(read: ChainRead, vet: VetProof): CheckDeps {
  return {
    readChain: async () => read,
    prove: async () => vet,
  };
}

describe("checkPayment", () => {
  it("returns PAID from an injected Celo read that matches vet402", async () => {
    const result = await checkPayment(
      {
        txInput: `https://celoscan.io/tx/${hash}`,
        recipient,
        expectedAmount: "1",
        token: "USDC",
      },
      deps(
        {
          ok: true,
          state: "mined",
          status: "success",
          timestamp: 1_797_486_068,
          transfers: [
            {
              token: usdc.address.toLowerCase(),
              from: sender,
              to: recipient,
              amount: 1_000_000n,
            },
          ],
        },
        {
          ok: true,
          found: true,
          status: "confirmed",
          network: "eip155:42220",
          tx: hash,
          from: sender,
          to: recipient,
          asset: usdc.address,
          amount: 1_000_000n,
          explorer: `https://celoscan.io/tx/${hash}`,
        },
      ),
    );
    expect(result).toMatchObject({ type: "verdict", verdict: { kind: "PAID" } });
  });

  it("does not say not paid when the chain does not answer", async () => {
    let proved = false;
    const result = await checkPayment(
      {
        txInput: `https://celoscan.io/tx/${hash}`,
        recipient,
        expectedAmount: "1",
        token: "USDC",
      },
      {
        readChain: async () => ({ ok: false, error: "unreachable" }),
        prove: async () => {
          proved = true;
          return { ok: false, error: "unreachable" };
        },
      },
    );
    expect(proved).toBe(false);
    expect(result).toMatchObject({
      type: "verdict",
      verdict: { kind: "CHECK AGAIN" },
    });
    if (result.type === "verdict") {
      expect(result.verdict.reasons.join(" ")).toContain("Could not check");
      expect(result.verdict.reasons.join(" ")).not.toContain("NOT PAID");
    }
  });

  it("rejects an unsupported explorer before any read", async () => {
    const result = await checkPayment(
      {
        txInput: `https://etherscan.io/tx/${hash}`,
        recipient,
        expectedAmount: "1",
        token: "USDC",
      },
      {
        readChain: async () => {
          throw new Error("should not read");
        },
        prove: async () => {
          throw new Error("should not prove");
        },
      },
    );
    expect(result).toMatchObject({ type: "verdict", verdict: { kind: "CHECK AGAIN" } });
  });

  it("tells a Celo circle that a Base link is the wrong network", async () => {
    const result = await checkPayment({
      txInput: `https://basescan.org/tx/${hash}`,
      recipient,
      expectedAmount: "1",
      token: "cUSD",
      network: "celo",
    });
    expect(result).toEqual({
      type: "input",
      message: "This circle is on Celo. That link is a different network.",
    });
  });
});

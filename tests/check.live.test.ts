import { describe, expect, it } from "vitest";
import { checkPayment } from "../src/check";
import { formatAtomic } from "../src/money";
import { rpcCall } from "../src/rpc";
import { CHAINS, TOKENS } from "../src/tokens";

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

async function findSingleUsdcTransfer(): Promise<{ hash: string; to: string; amount: bigint }> {
  const usdc = TOKENS.celo.USDC!.address;
  const rpc = CHAINS.celo.rpc;
  const latest = BigInt((await rpcCall(rpc, "eth_blockNumber", [])) as string);
  const logs = (await rpcCall(rpc, "eth_getLogs", [
    {
      fromBlock: "0x" + (latest - 4000n).toString(16),
      toBlock: "0x" + latest.toString(16),
      address: usdc,
      topics: [TRANSFER],
    },
  ])) as { transactionHash: string }[];

  const seen = new Set<string>();
  for (const log of logs.reverse()) {
    if (seen.has(log.transactionHash)) continue;
    seen.add(log.transactionHash);
    if (seen.size > 30) break;
    const receipt = (await rpcCall(rpc, "eth_getTransactionReceipt", [log.transactionHash])) as {
      status?: string;
      logs?: { address?: string; topics?: string[]; data?: string }[];
    };
    if (receipt.status !== "0x1") continue;
    const transfers = (receipt.logs ?? []).filter(
      (item) => item.address?.toLowerCase() === usdc.toLowerCase() && item.topics?.[0]?.toLowerCase() === TRANSFER,
    );
    if (transfers.length !== 1) continue;
    const only = transfers[0];
    const amount = BigInt(only.data ?? "0x0");
    if (amount <= 0n || !only.topics || only.topics.length < 3) continue;
    return {
      hash: log.transactionHash,
      to: "0x" + only.topics[2].slice(-40).toLowerCase(),
      amount,
    };
  }
  throw new Error("no single-transfer Celo USDC transaction in the recent logs");
}

const feeAbstracted = "0x63233a545945544f827d05002a7e57b06ebe4e5e6016353e9e63d43e385874b2";
const failedFeeAbstracted = "0x11317bc2efaef51c3ee6f9ce2c07124d15a70dfbd67b9aabfe2d48dbd58b0256";
const lookAlikeUsdcTx = "0xc33bc0bef60cf8ef00bff65e74c2bc4d2b90e1370a138b22e9a362b7cc5615c2";
const lookAlikeRecipient = "0xcd1d049abdff6d1781d419ca7a897c389f2440e5";
const feeRecipient = "0xcd437749e43a154c07f3553504c68fbfd56b8778";
const nobody = "0x1111111111111111111111111111111111111111";

describe("real Celo fee-abstracted USDC payment", () => {
  it("says PAID for the USDC recipient and NOT PAID for another address", async () => {
    const paid = await checkPayment({
      txInput: feeAbstracted,
      recipient: feeRecipient,
      expectedAmount: "0.001",
      token: "USDC",
      network: "celo",
    });
    const unpaid = await checkPayment({
      txInput: feeAbstracted,
      recipient: nobody,
      expectedAmount: "0.001",
      token: "USDC",
      network: "celo",
    });
    const paidKind = paid.type === "verdict" ? paid.verdict.kind : paid.message;
    const unpaidKind = unpaid.type === "verdict" ? unpaid.verdict.kind : unpaid.message;
    const unpaidReason = unpaid.type === "verdict" ? unpaid.verdict.reasons.join(" ") : unpaid.message;
    expect(paidKind, `${feeAbstracted} paid=${paidKind}`).toBe("PAID");
    expect(unpaidKind, `${feeAbstracted} unpaid=${unpaidKind} ${unpaidReason}`).toBe("NOT PAID");
    expect(unpaidReason).toContain("It was sent to a different address.");
  }, 90_000);

  it("says NOT PAID for a same-symbol USDC look-alike, not official wording", async () => {
    const result = await checkPayment({
      txInput: lookAlikeUsdcTx,
      recipient: lookAlikeRecipient,
      expectedAmount: "0.3",
      token: "USDC",
      network: "celo",
    });
    const kind = result.type === "verdict" ? result.verdict.kind : result.message;
    const reasons = result.type === "verdict" ? result.verdict.reasons : [];
    const text = reasons.join(" ");
    expect(kind, `${lookAlikeUsdcTx} ${kind} ${text}`).toBe("NOT PAID");
    expect(text).toContain(
      "A token named USDC reached your address, but it is not the official USDC contract.",
    );
    expect(text).toContain("0x2a36…8fa7");
    expect(text).not.toContain("The token is the official USDC contract.");
    expect(text).not.toContain("It was sent to a different address.");
  }, 90_000);

  it("says NOT PAID when the transaction failed", async () => {
    const result = await checkPayment({
      txInput: failedFeeAbstracted,
      recipient: feeRecipient,
      expectedAmount: "0.001",
      token: "USDC",
      network: "celo",
    });
    const kind = result.type === "verdict" ? result.verdict.kind : result.message;
    const reasons = result.type === "verdict" ? result.verdict.reasons.join(" ") : result.message;
    expect(kind, `${failedFeeAbstracted} ${kind} ${reasons}`).toBe("NOT PAID");
    expect(reasons).toContain("The transaction failed.");
  }, 90_000);
});

describe("real Celo USDC payment", () => {
  it("says PAID for the recipient and NOT PAID for someone else", async () => {
    const tx = await findSingleUsdcTransfer();
    const link = `https://celoscan.io/tx/${tx.hash}`;
    const expectedAmount = formatAtomic(tx.amount, 6);
    const paid = await checkPayment({
      txInput: link,
      recipient: tx.to,
      expectedAmount,
      token: "USDC",
    });
    const unpaid = await checkPayment({
      txInput: link,
      recipient: "0x0000000000000000000000000000000000000001",
      expectedAmount,
      token: "USDC",
    });
    const paidKind = paid.type === "verdict" ? paid.verdict.kind : paid.message;
    const unpaidKind = unpaid.type === "verdict" ? unpaid.verdict.kind : unpaid.message;
    const detail = `${tx.hash} to ${tx.to} amount ${expectedAmount} paid=${paidKind} unpaid=${unpaidKind}`;
    expect(paidKind, detail).toBe("PAID");
    expect(unpaidKind, detail).toBe("NOT PAID");
  }, 90_000);
});

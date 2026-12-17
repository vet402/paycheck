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

import { transfersFromLogs, type RpcLog } from "./logs";
import { CHAINS, type ChainName } from "./tokens";
import type { ChainRead } from "./types";

const USER_AGENT = "Paycheck/0.1 (read-only)";

type Receipt = {
  status?: string;
  blockNumber?: string;
  logs?: RpcLog[];
};

export async function rpcCall(url: string, method: string, params: unknown[]): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": USER_AGENT,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  } catch {
    throw new Error("unreachable");
  }
  if (!response.ok) throw new Error("unreachable");
  const body = (await response.json()) as { result?: unknown; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message || "rpc error");
  return body.result;
}

export async function readChain(chain: ChainName, hash: string): Promise<ChainRead> {
  const url = CHAINS[chain].rpc;
  try {
    const receipt = (await rpcCall(url, "eth_getTransactionReceipt", [hash])) as Receipt | null;
    if (!receipt) {
      const pending = await rpcCall(url, "eth_getTransactionByHash", [hash]);
      return pending ? { ok: true, state: "pending" } : { ok: true, state: "not_found" };
    }
    if (receipt.status !== "0x1" && receipt.status !== "0x0") {
      return { ok: false, error: "unreachable" };
    }
    let timestamp: number | null = null;
    if (receipt.blockNumber) {
      const block = (await rpcCall(url, "eth_getBlockByNumber", [receipt.blockNumber, false])) as {
        timestamp?: string;
      } | null;
      if (block?.timestamp) timestamp = Number(BigInt(block.timestamp));
    }
    return {
      ok: true,
      state: "mined",
      status: receipt.status === "0x1" ? "success" : "failed",
      transfers: transfersFromLogs(receipt.logs ?? []),
      timestamp,
    };
  } catch {
    return { ok: false, error: "unreachable" };
  }
}

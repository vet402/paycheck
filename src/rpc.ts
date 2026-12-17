import { decodeAbiString } from "./abi";
import { fetchWithTimeout } from "./fetchTimeout";
import { transfersFromLogs, type RpcLog } from "./logs";
import { CHAINS, tokenOn, type ChainName, type TokenId } from "./tokens";
import type { ChainRead, Transfer } from "./types";

const ERC20_SYMBOL = "0x95d89b41";

const USER_AGENT = "Paycheck/0.1 (read-only)";

type Receipt = {
  status?: string;
  blockNumber?: string;
  logs?: RpcLog[];
};

export async function rpcCall(url: string, method: string, params: unknown[]): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchWithTimeout(url, {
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

export function shortenAddress(address: string): string {
  const lower = address.toLowerCase();
  if (!lower.startsWith("0x") || lower.length < 10) return lower;
  return `${lower.slice(0, 6)}…${lower.slice(-4)}`;
}

export async function readErc20Symbol(chain: ChainName, contract: string): Promise<string | null> {
  try {
    const hex = (await rpcCall(CHAINS[chain].rpc, "eth_call", [
      { to: contract, data: ERC20_SYMBOL },
      "latest",
    ])) as string;
    return decodeAbiString(hex);
  } catch {
    return null;
  }
}

/** Non-official ERC-20 that reached the recipient and reports the same symbol() as the chosen token. */
export async function lookAlikeToRecipient(
  chain: ChainName,
  token: TokenId,
  recipient: string,
  transfers: Transfer[],
): Promise<string | null> {
  const info = tokenOn(chain, token);
  if (!info) return null;
  const official = info.address.toLowerCase();
  const to = recipient.toLowerCase();
  const candidates = new Set<string>();
  for (const transfer of transfers) {
    if (transfer.to === to && transfer.token !== official && transfer.amount > 0n) {
      candidates.add(transfer.token);
    }
  }
  for (const contract of candidates) {
    const symbol = await readErc20Symbol(chain, contract);
    if (symbol === info.symbol) return contract;
  }
  return null;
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

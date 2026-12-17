import type { Transfer } from "./types";

export const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export type RpcLog = {
  address?: string;
  topics?: string[];
  data?: string;
};

export function transfersFromLogs(logs: RpcLog[]): Transfer[] {
  const transfers: Transfer[] = [];
  for (const log of logs) {
    const topics = log.topics ?? [];
    if (topics.length < 3) continue;
    if (topics[0].toLowerCase() !== TRANSFER_TOPIC) continue;
    if (!log.address || !log.data || log.data.length !== 66) continue;
    transfers.push({
      token: log.address.toLowerCase(),
      from: ("0x" + topics[1].slice(-40)).toLowerCase(),
      to: ("0x" + topics[2].slice(-40)).toLowerCase(),
      amount: BigInt(log.data),
    });
  }
  return transfers;
}

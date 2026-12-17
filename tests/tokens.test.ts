import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeAbiString } from "../src/abi";
import { rpcCall } from "../src/rpc";
import { CHAINS, TOKENS, tokenOn, type ChainName, type TokenId } from "../src/tokens";

const expected: {
  chain: ChainName;
  id: TokenId;
  address: string;
  symbol: string;
  decimals: number;
  source: string;
}[] = [
  {
    chain: "celo",
    id: "USDC",
    address: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
    symbol: "USDC",
    decimals: 6,
    source: "https://developers.circle.com/stablecoins/usdc-contract-addresses",
  },
  {
    chain: "celo",
    id: "USDT",
    address: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
    symbol: "USD\u20ae",
    decimals: 6,
    source: "https://tether.to/en/supported-protocols/",
  },
  {
    chain: "celo",
    id: "cUSD",
    address: "0x765DE816845861e75A25fCA122bb6898B8B1282a",
    symbol: "USDm",
    decimals: 18,
    source: "https://docs.celo.org/build/tools/contracts/stablecoin-contracts",
  },
  {
    chain: "base",
    id: "USDC",
    address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    symbol: "USDC",
    decimals: 6,
    source: "https://developers.circle.com/stablecoins/usdc-contract-addresses",
  },
];

describe("official token contracts", () => {
  const source = readFileSync(new URL("../src/tokens.ts", import.meta.url), "utf8");

  it("does not treat bridged Base USDT as official", () => {
    expect(TOKENS.base.USDT).toBeUndefined();
    expect(TOKENS.base.cUSD).toBeUndefined();
    expect(source).toContain("https://tether.to/en/supported-protocols/");
  });

  for (const item of expected) {
    it(`matches ${item.chain} ${item.id} on chain`, async () => {
      const token = tokenOn(item.chain, item.id);
      expect(token?.address).toBe(item.address);
      expect(token?.source).toBe(item.source);
      expect(token?.symbol).toBe(item.symbol);
      expect(token?.decimals).toBe(item.decimals);
      expect(source).toContain(item.source);

      const rpc = CHAINS[item.chain].rpc;
      const symbolHex = (await rpcCall(rpc, "eth_call", [{ to: item.address, data: "0x95d89b41" }, "latest"])) as string;
      const decimalsHex = (await rpcCall(rpc, "eth_call", [{ to: item.address, data: "0x313ce567" }, "latest"])) as string;
      expect(decodeAbiString(symbolHex)).toBe(item.symbol);
      expect(Number(BigInt(decimalsHex))).toBe(item.decimals);
    });
  }
});

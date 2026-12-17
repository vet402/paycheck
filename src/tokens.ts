export type ChainName = "celo" | "base";
export type TokenId = "USDC" | "USDT" | "cUSD";

export type TokenInfo = {
  address: string;
  decimals: number;
  /** Exact string returned by symbol() on chain. */
  symbol: string;
  source: string;
};

export const CHAINS = {
  celo: {
    chainId: 42220,
    eip155: "eip155:42220",
    rpc: "https://forno.celo.org",
    label: "Celo",
    explorerTx: "https://celoscan.io/tx/",
  },
  base: {
    chainId: 8453,
    eip155: "eip155:8453",
    rpc: "https://mainnet.base.org",
    label: "Base",
    explorerTx: "https://basescan.org/tx/",
  },
} as const;

export const TOKEN_LABEL: Record<TokenId, string> = {
  USDC: "USDC",
  USDT: "USDT",
  cUSD: "cUSD",
};

export const TOKENS: Record<ChainName, Partial<Record<TokenId, TokenInfo>>> = {
  celo: {
    // Circle native USDC on Celo.
    // https://developers.circle.com/stablecoins/usdc-contract-addresses
    USDC: {
      address: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C",
      decimals: 6,
      symbol: "USDC",
      source: "https://developers.circle.com/stablecoins/usdc-contract-addresses",
    },
    // Tether USD₮ on Celo. symbol() returns "USD₮", not the letters USDT.
    // https://tether.to/en/supported-protocols/
    USDT: {
      address: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
      decimals: 6,
      symbol: "USD\u20ae",
      source: "https://tether.to/en/supported-protocols/",
    },
    // The contract people still call cUSD. Celo docs list it as USDm (Mento).
    // name() is "Mento Dollar", symbol() is "USDm", decimals() is 18.
    // https://docs.celo.org/build/tools/contracts/stablecoin-contracts
    cUSD: {
      address: "0x765DE816845861e75A25fCA122bb6898B8B1282a",
      decimals: 18,
      symbol: "USDm",
      source: "https://docs.celo.org/build/tools/contracts/stablecoin-contracts",
    },
  },
  base: {
    // Circle native USDC on Base.
    // https://developers.circle.com/stablecoins/usdc-contract-addresses
    // Tether's supported-protocols page lists Celo and does not list Base,
    // so the bridged Base USDT contract is not treated as official.
    // https://tether.to/en/supported-protocols/
    USDC: {
      address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      decimals: 6,
      symbol: "USDC",
      source: "https://developers.circle.com/stablecoins/usdc-contract-addresses",
    },
  },
};

export function tokenOn(chain: ChainName, id: TokenId): TokenInfo | undefined {
  return TOKENS[chain][id];
}

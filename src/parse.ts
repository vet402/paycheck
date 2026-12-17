import type { ChainName } from "./tokens";

const HASH = /^0x[0-9a-fA-F]{64}$/i;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export type ParsedTx =
  | { ok: true; hash: string; chain: ChainName | null }
  | { ok: false; error: "invalid" | "unsupported" };

export function parseAddress(raw: string): string | null {
  const value = raw.trim();
  if (!ADDRESS.test(value)) return null;
  return value.toLowerCase();
}

export function parseTxInput(raw: string): ParsedTx {
  const input = raw.trim();
  if (HASH.test(input)) {
    return { ok: true, hash: input.toLowerCase(), chain: null };
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, error: "invalid" };
  }

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  let chain: ChainName | null = null;
  if (host === "celoscan.io") chain = "celo";
  else if (host === "basescan.org") chain = "base";
  else if (host.includes("scan") || host.includes("explorer") || host.includes("blockscout")) {
    return { ok: false, error: "unsupported" };
  } else {
    return { ok: false, error: "invalid" };
  }

  const match = url.pathname.match(/\/tx\/(0x[0-9a-fA-F]{64})/i);
  if (!match) return { ok: false, error: "invalid" };
  return { ok: true, hash: match[1].toLowerCase(), chain };
}

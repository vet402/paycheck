import { fetchWithTimeout } from "./fetchTimeout";
import type { VetProof, VetStatus } from "./types";

export const VET402_URL = "https://vet402.com/mcp";

const STATUSES: readonly VetStatus[] = ["confirmed", "failed", "not_found", "unsupported_network"];

export function parseMcpBody(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return JSON.parse(trimmed) as unknown;
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("data:"));
  if (lines.length === 0) throw new Error("no sse data");
  return JSON.parse(lines[lines.length - 1].slice(5).trim()) as unknown;
}

function stringOrNull(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  return undefined;
}

export function proofFromMcp(payload: unknown): VetProof {
  if (!payload || typeof payload !== "object") return { ok: false, error: "bad_response" };
  const root = payload as {
    error?: unknown;
    result?: {
      isError?: boolean;
      structuredContent?: unknown;
      content?: { text?: string }[];
    };
  };
  if (root.error || root.result?.isError) return { ok: false, error: "bad_response" };

  let data: unknown = root.result?.structuredContent;
  if (data === undefined && root.result?.content?.[0]?.text) {
    try {
      data = JSON.parse(root.result.content[0].text) as unknown;
    } catch {
      return { ok: false, error: "bad_response" };
    }
  }
  if (!data || typeof data !== "object") return { ok: false, error: "bad_response" };

  const row = data as Record<string, unknown>;
  if (!STATUSES.includes(row.status as VetStatus)) return { ok: false, error: "bad_response" };
  if (typeof row.found !== "boolean" || typeof row.network !== "string" || typeof row.tx !== "string") {
    return { ok: false, error: "bad_response" };
  }

  let amount: bigint | null;
  if (row.amount === null || row.amount === undefined) amount = null;
  else if (typeof row.amount === "string" && /^\d+$/.test(row.amount)) amount = BigInt(row.amount);
  else return { ok: false, error: "bad_response" };

  const from = stringOrNull(row.from);
  const to = stringOrNull(row.to);
  const asset = stringOrNull(row.asset);
  const explorer = stringOrNull(row.explorer);
  if (from === undefined || to === undefined || asset === undefined || explorer === undefined) {
    return { ok: false, error: "bad_response" };
  }

  return {
    ok: true,
    found: row.found,
    status: row.status as VetStatus,
    network: row.network,
    tx: row.tx,
    from,
    to,
    asset,
    amount,
    explorer,
  };
}

export async function checkPaymentProof(
  network: string,
  transaction: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VetProof> {
  try {
    const response = await fetchWithTimeout(
      VET402_URL,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-03-26",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "check_payment_proof",
            arguments: { network, transaction },
          },
        }),
      },
      undefined,
      fetchImpl,
    );
    if (!response.ok) return { ok: false, error: "unreachable" };
    return proofFromMcp(parseMcpBody(await response.text()));
  } catch {
    return { ok: false, error: "unreachable" };
  }
}

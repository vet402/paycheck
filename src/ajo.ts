import type { CheckRequest } from "./check";
import { parseAddress } from "./parse";
import { parseHumanAmount } from "./money";
import { tokenOn, type ChainName, type TokenId } from "./tokens";
import type { VerdictKind } from "./types";

export type Circle = {
  name: string;
  amount: string;
  token: TokenId;
  chain: ChainName;
  collector: string;
  members: string[];
};

export type SavedCheck = {
  tx: string;
  kind: VerdictKind;
  reasons: string[];
  at: string;
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const TOKEN_IDS: readonly TokenId[] = ["USDC", "USDT", "cUSD"];
const CHAINS: readonly ChainName[] = ["celo", "base"];

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function bytesFromBase64Url(value: string): Uint8Array {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/") + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encodeCircle(circle: Circle): string {
  const payload = {
    n: circle.name,
    a: circle.amount,
    t: circle.token,
    h: circle.chain,
    c: circle.collector,
    m: circle.members,
  };
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}

export function decodeCircle(code: string): Circle | null {
  try {
    const json = new TextDecoder().decode(bytesFromBase64Url(code));
    const row = JSON.parse(json) as Record<string, unknown>;
    if (!row || typeof row !== "object") return null;
    if (typeof row.n !== "string" || row.n.trim() === "") return null;
    if (typeof row.a !== "string") return null;
    if (typeof row.t !== "string" || !TOKEN_IDS.includes(row.t as TokenId)) return null;
    if (typeof row.h !== "string" || !CHAINS.includes(row.h as ChainName)) return null;
    if (typeof row.c !== "string" || !parseAddress(row.c)) return null;
    if (!Array.isArray(row.m) || row.m.length === 0) return null;
    if (!row.m.every((name) => typeof name === "string" && name.trim() !== "")) return null;
    const token = row.t as TokenId;
    const chain = row.h as ChainName;
    if (!tokenOn(chain, token)) return null;
    const amount = parseHumanAmount(row.a, tokenOn(chain, token)!.decimals);
    if (!amount.ok) return null;
    const members = row.m.map((name) => (name as string).trim());
    if (new Set(members).size !== members.length) return null;
    return {
      name: row.n.trim(),
      amount: row.a.trim(),
      token,
      chain,
      collector: parseAddress(row.c)!,
      members,
    };
  } catch {
    return null;
  }
}

export function storageKey(code: string): string {
  return `paycheck:circle:${code}`;
}

export function pickMemberResult<T>(
  memory: { has(key: string): boolean; get(key: string): T | null | undefined },
  key: string,
  saved: T | null,
): T | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  return saved;
}

const VERDICT_KINDS: readonly VerdictKind[] = ["PAID", "NOT PAID", "CHECK AGAIN"];

function normalizeSavedCheck(value: unknown): SavedCheck | null {
  if (!value || typeof value !== "object") return null;
  const row = value as SavedCheck;
  if (typeof row.tx !== "string" || typeof row.at !== "string") return null;
  if (!VERDICT_KINDS.includes(row.kind)) return null;
  if (!Array.isArray(row.reasons) || !row.reasons.every((reason) => typeof reason === "string")) return null;
  return row;
}

export function memberCheckRequest(circle: Circle, txInput: string): CheckRequest {
  return {
    txInput,
    recipient: circle.collector,
    expectedAmount: circle.amount,
    token: circle.token,
    network: circle.chain,
  };
}

export function loadChecks(storage: StorageLike, code: string): Record<string, SavedCheck> {
  const raw = storage.getItem(storageKey(code));
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, SavedCheck> = {};
    for (const [member, value] of Object.entries(parsed)) {
      const check = normalizeSavedCheck(value);
      if (check) out[member] = check;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCheck(storage: StorageLike, code: string, member: string, check: SavedCheck): void {
  const all = loadChecks(storage, code);
  all[member] = check;
  storage.setItem(storageKey(code), JSON.stringify(all));
}

export function createCircle(draft: {
  name: string;
  amount: string;
  token: TokenId;
  chain: ChainName;
  collector: string;
  names: string;
}): { ok: true; circle: Circle } | { ok: false; message: string } {
  const name = draft.name.trim();
  if (!name) return { ok: false, message: "Give the circle a name." };
  const collector = parseAddress(draft.collector);
  if (!collector) {
    return { ok: false, message: "Enter the collector address. It starts with 0x." };
  }
  const info = tokenOn(draft.chain, draft.token);
  if (!info) {
    return { ok: false, message: `${draft.token} is not on ${draft.chain === "celo" ? "Celo" : "Base"}.` };
  }
  const amount = parseHumanAmount(draft.amount, info.decimals);
  if (!amount.ok) return { ok: false, message: amount.reason };
  const members = draft.names
    .split(/\r?\n|,/)
    .map((member) => member.trim())
    .filter((member) => member !== "");
  if (members.length === 0) return { ok: false, message: "Add at least one member name." };
  if (new Set(members).size !== members.length) {
    return { ok: false, message: "Use a different name for each member." };
  }
  return {
    ok: true,
    circle: {
      name,
      amount: draft.amount.trim(),
      token: draft.token,
      chain: draft.chain,
      collector,
      members,
    },
  };
}

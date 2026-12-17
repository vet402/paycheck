export function parseHumanAmount(
  raw: string,
  decimals: number,
): { ok: true; atomic: bigint } | { ok: false; reason: string } {
  const s = raw.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) {
    return { ok: false, reason: "Enter an amount like 10 or 10.50." };
  }
  const [whole, frac = ""] = s.split(".");
  if (whole.length > 24) {
    return { ok: false, reason: "That amount is too long." };
  }
  if (frac.length > decimals) {
    return { ok: false, reason: "That amount has too many decimal places." };
  }
  const atomic = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0"));
  if (atomic <= 0n) {
    return { ok: false, reason: "Enter an amount above zero." };
  }
  return { ok: true, atomic };
}

export function formatAtomic(atomic: bigint, decimals: number): string {
  const negative = atomic < 0n;
  const value = negative ? -atomic : atomic;
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const frac = (value % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  const text = frac ? `${whole}.${frac}` : `${whole}`;
  return negative ? `-${text}` : text;
}

export function formatUtc(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm} UTC`;
}

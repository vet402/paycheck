export function decodeAbiString(hex: string): string {
  if (!hex || hex === "0x") {
    throw new Error("empty abi string");
  }
  const h = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (h.length < 128) {
    throw new Error("short abi string");
  }
  const length = Number(BigInt("0x" + h.slice(64, 128)));
  const data = h.slice(128, 128 + length * 2);
  if (data.length !== length * 2) {
    throw new Error("truncated abi string");
  }
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    bytes[i] = Number.parseInt(data.slice(i * 2, i * 2 + 2), 16);
  }
  return new TextDecoder().decode(bytes);
}

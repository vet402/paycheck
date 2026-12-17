import { describe, expect, it } from "vitest";
import { parseMcpBody, proofFromMcp } from "../src/vet402";

describe("vet402 payload", () => {
  it("reads check_payment_proof from an SSE body", () => {
    const structured = {
      found: true,
      network: "eip155:42220",
      tx: "0x" + "ab".repeat(32),
      from: "0x" + "11".repeat(20),
      to: "0x" + "22".repeat(20),
      asset: "0xceba9300f2b948710d2653dd7b07f33a8b32118c",
      amount: "1000000",
      status: "confirmed",
      explorer: "https://celoscan.io/tx/0x" + "ab".repeat(32),
    };
    const text = `event: message\ndata: ${JSON.stringify({
      result: { structuredContent: structured, content: [{ type: "text", text: JSON.stringify(structured) }] },
    })}`;
    const proof = proofFromMcp(parseMcpBody(text));
    expect(proof.ok).toBe(true);
    if (proof.ok) expect(proof.amount).toBe(1_000_000n);
  });
});

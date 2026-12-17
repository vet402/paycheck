import { describe, expect, it } from "vitest";
import { parseAddress, parseTxInput } from "../src/parse";

const HASH = "0x65efa52ec0e219283d2675c3fc532b0ee2309298fd6c2c59ecf00ff48fc63498";

describe("parseTxInput", () => {
  it("accepts a bare transaction code", () => {
    expect(parseTxInput(`  ${HASH.toUpperCase()}  `)).toEqual({
      ok: true,
      hash: HASH,
      chain: null,
    });
  });

  it("reads a CeloScan link", () => {
    expect(parseTxInput(`https://celoscan.io/tx/${HASH}?utm=1`)).toEqual({
      ok: true,
      hash: HASH,
      chain: "celo",
    });
  });

  it("reads a BaseScan link", () => {
    expect(parseTxInput(`https://www.basescan.org/tx/${HASH}`)).toEqual({
      ok: true,
      hash: HASH,
      chain: "base",
    });
  });

  it("rejects an unsupported explorer", () => {
    expect(parseTxInput(`https://etherscan.io/tx/${HASH}`)).toEqual({ ok: false, error: "unsupported" });
  });

  it("rejects text that is not a transaction", () => {
    expect(parseTxInput("hello")).toEqual({ ok: false, error: "invalid" });
    expect(parseTxInput("https://example.com/paid")).toEqual({ ok: false, error: "invalid" });
  });
});

describe("parseAddress", () => {
  it("accepts a 20-byte address and rejects a short one", () => {
    expect(parseAddress("0xA52975c87fdbbb18279baa5e30efca4e407bff12")).toBe(
      "0xa52975c87fdbbb18279baa5e30efca4e407bff12",
    );
    expect(parseAddress("0x1234")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { TRANSFER_TOPIC, transfersFromLogs } from "../src/logs";

describe("transfersFromLogs", () => {
  it("reads an ERC-20 Transfer and ignores other logs", () => {
    const from = "0x" + "11".repeat(20);
    const to = "0x" + "22".repeat(20);
    const token = "0x" + "33".repeat(20);
    const transfers = transfersFromLogs([
      { address: token, topics: ["0xdead"], data: "0x" + "0".repeat(64) },
      {
        address: token.toUpperCase(),
        topics: [TRANSFER_TOPIC, "0x" + from.slice(2).padStart(64, "0"), "0x" + to.slice(2).padStart(64, "0")],
        data: "0x" + (1_000_000n).toString(16).padStart(64, "0"),
      },
    ]);
    expect(transfers).toEqual([{ token, from, to, amount: 1_000_000n }]);
  });
});

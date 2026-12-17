import { describe, expect, it } from "vitest";
import { escapeHtml } from "../src/html";
import { renderApp } from "../src/view";

describe("renderApp", () => {
  it("stamps PAID only for a paid result", () => {
    const paid = renderApp({
      screen: "check",
      busy: false,
      fields: { tx: "", recipient: "", amount: "", token: "USDC" },
      result: {
        type: "verdict",
        verdict: { kind: "PAID", reasons: ["The transaction is confirmed."], explorer: null },
      },
    });
    expect(paid).toContain('data-verdict="PAID"');

    const again = renderApp({
      screen: "check",
      busy: false,
      fields: { tx: "", recipient: "", amount: "", token: "USDC" },
      result: {
        type: "verdict",
        verdict: {
          kind: "CHECK AGAIN",
          reasons: ["Could not check. The chain did not answer. This is not marked not paid."],
          explorer: null,
        },
      },
    });
    expect(again).toContain('data-verdict="CHECK AGAIN"');
    expect(again).not.toContain('data-verdict="PAID"');
    expect(again).toContain("not marked not paid");
  });

  it("escapes a member name", () => {
    expect(escapeHtml(`<b>"&'`)).toBe("&lt;b&gt;&quot;&amp;&#39;");
    const html = renderApp({
      screen: "ajo",
      shareUrl: "https://example.test/#ajo/abc",
      persistent: true,
      notice: null,
      circle: {
        name: "Market",
        amount: "1",
        token: "USDC",
        chain: "celo",
        collector: "0x" + "ab".repeat(20),
        members: ["<b>"],
      },
      members: [{ name: "<b>", tx: "", busy: false, result: null }],
    });
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;b&gt;");
  });

  it("drops a javascript explorer link", () => {
    const html = renderApp({
      screen: "check",
      busy: false,
      fields: { tx: "", recipient: "", amount: "", token: "USDC" },
      result: {
        type: "verdict",
        verdict: { kind: "PAID", reasons: ["The transaction is confirmed."], explorer: "javascript:alert(1)" },
      },
    });
    expect(html).not.toContain("javascript:");
  });
});

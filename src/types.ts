export type VerdictKind = "PAID" | "NOT PAID" | "CHECK AGAIN";

export type Verdict = {
  kind: VerdictKind;
  reasons: string[];
  explorer: string | null;
};

export type Transfer = {
  token: string;
  from: string;
  to: string;
  amount: bigint;
};

export type VetStatus = "confirmed" | "failed" | "not_found" | "unsupported_network";

export type VetProof =
  | {
      ok: true;
      found: boolean;
      status: VetStatus;
      network: string;
      tx: string;
      from: string | null;
      to: string | null;
      asset: string | null;
      amount: bigint | null;
      explorer: string | null;
    }
  | { ok: false; error: "unreachable" | "bad_response" };

export type ChainRead =
  | { ok: false; error: "unreachable" }
  | { ok: true; state: "not_found" }
  | { ok: true; state: "pending" }
  | {
      ok: true;
      state: "mined";
      status: "success" | "failed";
      transfers: Transfer[];
      timestamp: number | null;
    };

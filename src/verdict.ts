import { shortenAddress } from "./rpc";
import { formatUtc } from "./money";
import { CHAINS, TOKEN_LABEL, tokenOn, type ChainName, type TokenId } from "./tokens";
import type { ChainRead, Transfer, Verdict, VetProof } from "./types";

export type DecideInput = {
  chain: ChainName;
  token: TokenId;
  recipient: string;
  expectedAtomic: bigint;
  hash: string;
  vet: VetProof;
  chainRead: ChainRead;
  /** Set when a non-official contract with a matching symbol() credited the recipient. */
  lookAlikeContract?: string | null;
};

const DISAGREE = "The two checks disagree. Check again. This is not marked paid.";

function again(reasons: string[], explorer: string | null = null): Verdict {
  return { kind: "CHECK AGAIN", reasons, explorer };
}

function explorerFor(input: DecideInput, vetExplorer: string | null): string {
  return vetExplorer ?? `${CHAINS[input.chain].explorerTx}${input.hash}`;
}

export function decide(input: DecideInput): Verdict {
  const label = TOKEN_LABEL[input.token];
  const info = tokenOn(input.chain, input.token);
  if (!info) {
    return again([`${label} is not on ${CHAINS[input.chain].label}.`]);
  }
  const official = info.address.toLowerCase();

  if (!input.chainRead.ok) {
    return again(["Could not check. The chain did not answer. This is not marked not paid."]);
  }
  if (!input.vet.ok) {
    return again(["Could not check. The payment reader did not answer. This is not marked not paid."]);
  }

  const explorer = explorerFor(input, input.vet.explorer);

  if (input.vet.status === "unsupported_network") {
    return again(["This network is not supported. Paste a CeloScan or BaseScan link."], explorer);
  }

  const read = input.chainRead;
  if (read.state === "pending") {
    if (input.vet.status === "not_found" || !input.vet.found) {
      return again(["This transaction is not confirmed yet. Check again in a minute."], explorer);
    }
    return again([DISAGREE], explorer);
  }
  if (read.state === "not_found") {
    if (input.vet.status === "not_found" || !input.vet.found) {
      return again(["This transaction is not on the chain yet. Check again in a minute."], explorer);
    }
    return again([DISAGREE], explorer);
  }

  if (input.vet.status === "not_found" || !input.vet.found) {
    return again([DISAGREE], explorer);
  }
  if (input.vet.network !== CHAINS[input.chain].eip155) {
    return again([DISAGREE], explorer);
  }

  if (read.status === "failed" || input.vet.status === "failed") {
    return { kind: "NOT PAID", reasons: ["The transaction failed."], explorer };
  }
  if (input.vet.status !== "confirmed") {
    return again([DISAGREE], explorer);
  }

  const asset = input.vet.asset?.toLowerCase() ?? null;
  const to = input.vet.to?.toLowerCase() ?? null;
  const from = input.vet.from?.toLowerCase() ?? null;
  const amount = input.vet.amount;
  const recipient = input.recipient.toLowerCase();
  if (!opinionAgrees(read.transfers, { asset, to, from, amount })) {
    return again([DISAGREE], explorer);
  }

  const received = sumTo(read.transfers, official, recipient);
  const lookAlike = input.lookAlikeContract?.toLowerCase() ?? null;
  const when =
    read.timestamp === null
      ? "The time could not be read."
      : `It happened at ${formatUtc(read.timestamp)}.`;

  if (received > 0n) {
    const enough = received >= input.expectedAtomic;
    return explained(enough ? "PAID" : "NOT PAID", "official", true, enough, when, label, explorer);
  }

  if (lookAlike) {
    return {
      kind: "NOT PAID",
      explorer,
      reasons: [
        "The transaction is confirmed.",
        lookAlikeReason(label, lookAlike),
        `No official ${label} reached your address.`,
        when,
      ],
    };
  }

  if (asset !== null && asset !== official) {
    const other = sumTo(read.transfers, asset, recipient);
    const toUser = to === null ? other > 0n : to === recipient;
    const enough = (amount ?? other) >= input.expectedAtomic;
    return explained("NOT PAID", "not_official", toUser, enough, when, label, explorer);
  }

  return explained("NOT PAID", "not_official", false, false, when, label, explorer);
}

function lookAlikeReason(label: string, contract: string): string {
  return `A token named ${label} reached your address, but it is not the official ${label} contract. (${shortenAddress(contract)})`;
}

function opinionAgrees(
  transfers: Transfer[],
  opinion: { asset: string | null; to: string | null; from: string | null; amount: bigint | null },
): boolean {
  if (opinion.asset === null && opinion.to === null && opinion.from === null && opinion.amount === null) {
    return true;
  }
  return transfers.some(
    (transfer) =>
      (opinion.asset === null || transfer.token === opinion.asset) &&
      (opinion.to === null || transfer.to === opinion.to) &&
      (opinion.from === null || transfer.from === opinion.from) &&
      (opinion.amount === null || transfer.amount === opinion.amount),
  );
}

function sumTo(transfers: Transfer[], token: string, to: string): bigint {
  let total = 0n;
  for (const transfer of transfers) {
    if (transfer.token === token && transfer.to === to) total += transfer.amount;
  }
  return total;
}

function explained(
  kind: "PAID" | "NOT PAID",
  tokenLine: "official" | "not_official" | string,
  toUser: boolean,
  enough: boolean,
  when: string,
  label: string,
  explorer: string,
): Verdict {
  const tokenReason =
    tokenLine === "official"
      ? `The token is the official ${label} contract.`
      : tokenLine === "not_official"
        ? `The token is not the official ${label} contract.`
        : tokenLine;

  return {
    kind,
    explorer,
    reasons: [
      "The transaction is confirmed.",
      tokenReason,
      toUser ? "It was sent to your address." : "It was sent to a different address.",
      enough ? "The amount is at least what you expected." : "The amount is less than what you expected.",
      when,
    ],
  };
}
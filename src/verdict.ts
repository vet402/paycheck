import { formatUtc } from "./money";
import { CHAINS, TOKEN_LABEL, tokenOn, type ChainName, type TokenId } from "./tokens";
import type { ChainRead, Verdict, VetProof } from "./types";

export type DecideInput = {
  chain: ChainName;
  token: TokenId;
  recipient: string;
  expectedAtomic: bigint;
  hash: string;
  vet: VetProof;
  chainRead: ChainRead;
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
    if (read.status === "failed" && input.vet.status === "failed") {
      return { kind: "NOT PAID", reasons: ["The transaction failed."], explorer };
    }
    return again([DISAGREE], explorer);
  }
  if (input.vet.status !== "confirmed") {
    return again([DISAGREE], explorer);
  }

  const asset = input.vet.asset?.toLowerCase() ?? null;
  const to = input.vet.to?.toLowerCase() ?? null;
  const from = input.vet.from?.toLowerCase() ?? null;
  const amount = input.vet.amount;
  if (!asset || !to || amount === null) {
    return again(
      ["Could not check. The payment reader sent an incomplete answer. This is not marked not paid."],
      explorer,
    );
  }

  const match = read.transfers.find(
    (transfer) =>
      transfer.token === asset &&
      transfer.to === to &&
      transfer.amount === amount &&
      (from === null || transfer.from === from),
  );
  if (!match) return again([DISAGREE], explorer);

  const tokenOk = asset === official;
  const toUser = to === input.recipient.toLowerCase();
  const enough = amount >= input.expectedAtomic;
  const when =
    read.timestamp === null
      ? "The time could not be read."
      : `It happened at ${formatUtc(read.timestamp)}.`;
  const reasons = [
    "The transaction is confirmed.",
    tokenOk
      ? `The token is the official ${label} contract.`
      : `The token is not the official ${label} contract.`,
    toUser ? "It was sent to your address." : "It was sent to a different address.",
    enough ? "The amount is at least what you expected." : "The amount is less than what you expected.",
    when,
  ];

  if (tokenOk && toUser && enough) {
    return { kind: "PAID", reasons, explorer };
  }
  return { kind: "NOT PAID", reasons, explorer };
}

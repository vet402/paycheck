import { parseHumanAmount } from "./money";
import { parseAddress, parseTxInput } from "./parse";
import { lookAlikeToRecipient, readChain } from "./rpc";
import { CHAINS, TOKEN_LABEL, tokenOn, type ChainName, type TokenId } from "./tokens";
import type { ChainRead, Verdict, VetProof } from "./types";
import { decide } from "./verdict";
import { checkPaymentProof } from "./vet402";

export type CheckRequest = {
  txInput: string;
  recipient: string;
  expectedAmount: string;
  token: TokenId;
  network?: ChainName;
};

export type CheckResult = { type: "input"; message: string } | { type: "verdict"; verdict: Verdict };

export type CheckDeps = {
  readChain: (chain: ChainName, hash: string) => Promise<ChainRead>;
  prove: (network: string, hash: string) => Promise<VetProof>;
};

const defaultDeps: CheckDeps = {
  readChain,
  prove: (network, hash) => checkPaymentProof(network, hash),
};

function verdict(reasons: string[], explorer: string | null = null): CheckResult {
  return { type: "verdict", verdict: { kind: "CHECK AGAIN", reasons, explorer } };
}

export async function checkPayment(request: CheckRequest, deps: CheckDeps = defaultDeps): Promise<CheckResult> {
  const parsed = parseTxInput(request.txInput);
  if (!parsed.ok) {
    if (parsed.error === "unsupported") {
      return verdict(["This network is not supported. Paste a CeloScan or BaseScan link."]);
    }
    return { type: "input", message: "Paste a transaction code, or a CeloScan or BaseScan link." };
  }

  const recipient = parseAddress(request.recipient);
  if (!recipient) {
    return {
      type: "input",
      message: "Enter the address that should receive the money. It starts with 0x.",
    };
  }

  if (request.network && parsed.chain && parsed.chain !== request.network) {
    return {
      type: "input",
      message: `This circle is on ${CHAINS[request.network].label}. That link is a different network.`,
    };
  }

  const chains: ChainName[] = request.network
    ? [request.network]
    : parsed.chain
      ? [parsed.chain]
      : ["celo", "base"];

  const homes = chains.filter((chain) => tokenOn(chain, request.token));
  if (homes.length === 0) {
    const where = chains.map((chain) => CHAINS[chain].label).join(" or ");
    return verdict([`${TOKEN_LABEL[request.token]} is not on ${where}.`]);
  }

  const shape = request.expectedAmount.trim();
  if (!/^\d+(\.\d+)?$/.test(shape)) {
    return { type: "input", message: "Enter an amount like 10 or 10.50." };
  }
  const decimalChecks = homes.map((chain) => parseHumanAmount(shape, tokenOn(chain, request.token)!.decimals));
  if (decimalChecks.every((item) => !item.ok)) {
    return { type: "input", message: decimalChecks[0].ok ? "Enter an amount like 10 or 10.50." : decimalChecks[0].reason };
  }

  const reads = await Promise.all(
    chains.map(async (chain) => ({ chain, read: await deps.readChain(chain, parsed.hash) })),
  );
  const hits = reads.filter((item) => item.read.ok && item.read.state !== "not_found");
  if (hits.length > 1) {
    return verdict(["This code is on more than one network. Paste the explorer link."]);
  }

  if (hits.length === 1) {
    const chain = hits[0].chain;
    const info = tokenOn(chain, request.token);
    if (!info) return verdict([`${TOKEN_LABEL[request.token]} is not on ${CHAINS[chain].label}.`]);
    const amount = parseHumanAmount(shape, info.decimals);
    if (!amount.ok) return { type: "input", message: amount.reason };
    const vet = await deps.prove(CHAINS[chain].eip155, parsed.hash);
    const chainRead = hits[0].read;
    const lookAlikeContract =
      chainRead.ok && chainRead.state === "mined" && chainRead.status === "success"
        ? await lookAlikeToRecipient(chain, request.token, recipient, chainRead.transfers)
        : null;
    return {
      type: "verdict",
      verdict: decide({
        chain,
        token: request.token,
        recipient,
        expectedAtomic: amount.atomic,
        hash: parsed.hash,
        vet,
        chainRead,
        lookAlikeContract,
      }),
    };
  }

  if (reads.some((item) => !item.read.ok)) {
    return verdict(["Could not check. The chain did not answer. This is not marked not paid."]);
  }

  const proofs = await Promise.all(chains.map((chain) => deps.prove(CHAINS[chain].eip155, parsed.hash)));
  const sawPayment = proofs.some(
    (proof) => proof.ok && proof.found && proof.status !== "not_found" && proof.status !== "unsupported_network",
  );
  if (sawPayment) return verdict(["The two checks disagree. Check again. This is not marked paid."]);
  if (proofs.some((proof) => !proof.ok)) {
    return verdict(["Could not check. The payment reader did not answer. This is not marked not paid."]);
  }
  return verdict(["This transaction is not on the chain yet. Check again in a minute."]);
}

import { TOKENS } from "../../src/tokens";
import type { Transfer } from "../../src/types";

export const feeAbstractedHash =
  "0x63233a545945544f827d05002a7e57b06ebe4e5e6016353e9e63d43e385874b2";
export const feePayer = "0xe80957908ba3f602d26a448311db9d4b9b7eb3de";
export const feeRecipient = "0xcd437749e43a154c07f3553504c68fbfd56b8778";

export function feeAbstractedTransfers(): Transfer[] {
  const usdc = TOKENS.celo.USDC!;
  const usdt = "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e";
  const zero = "0x0000000000000000000000000000000000000000";
  const feeSink = "0x4200000000000000000000000000000000000011";
  return [
    { token: usdc.address.toLowerCase(), from: feePayer, to: zero, amount: 3_049n },
    { token: usdt, from: "0xfb4863fc2fe52a8131696e4a3a86676cff40a806", to: feePayer, amount: 4_788n },
    { token: usdc.address.toLowerCase(), from: zero, to: feePayer, amount: 3_049n },
    { token: usdc.address.toLowerCase(), from: feePayer, to: feeSink, amount: 0n },
    { token: usdc.address.toLowerCase(), from: feePayer, to: feeRecipient, amount: 2_476n },
  ];
}
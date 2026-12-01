// Fund history from CURRENT STATE, not from event logs.
//
// v1 replayed every contract event since deployment. That needs a node that
// still serves old logs, and public providers prune them (publicnode keeps
// ~75 days) or charge for them. The vault, however, stores each epoch's
// result forever: what came in, what went out, and when. Every node must
// serve current state, so reading those structs keeps working for as long
// as the chain exists.
//
// The price per share of a settled epoch is the ratio of its recorded
// inputs and outputs. Both sides were sized at the same strike with OZ
// floor rounding, so the ratio reproduces the strike to ~1e-6; the side
// with more share units is the more precise one.
import { ONE_SHARE } from "../config/addresses";

/** `epochs(id)` as returned by the vault. */
export type EpochStruct = readonly [
  totalDepositAssets: bigint,
  totalRedeemShares: bigint,
  sharesMinted: bigint,
  assetsSetAside: bigint,
  cutoffAt: bigint,
  fulfilledAt: bigint,
];

export interface Settlement {
  id: number;
  at: number; // unix seconds of fulfillEpoch()
  depositsIn: bigint; // USDC that joined the fund
  withdrawalsOut: bigint; // USDC paid out to redeemers
  sharesIssued: bigint;
  sharesRedeemed: bigint;
  /** USDC per whole share at the strike; undefined for an empty epoch. */
  price?: bigint;
}

export function strikePrice(e: EpochStruct): bigint | undefined {
  const [deposits, redeemShares, sharesMinted, assetsOut] = e;
  if (redeemShares > sharesMinted) return (assetsOut * ONE_SHARE) / redeemShares;
  if (sharesMinted > 0n) return (deposits * ONE_SHARE) / sharesMinted;
  return undefined;
}

/** Settled epochs, oldest first. Ids start at 1 (0 is a sentinel). */
export function toSettlements(structs: readonly EpochStruct[]): Settlement[] {
  return structs
    .map((e, i) => ({ e, id: i + 1 }))
    .filter(({ e }) => e[5] !== 0n)
    .map(({ e, id }) => ({
      id,
      at: Number(e[5]),
      depositsIn: e[0],
      withdrawalsOut: e[3],
      sharesIssued: e[2],
      sharesRedeemed: e[1],
      price: strikePrice(e),
    }));
}

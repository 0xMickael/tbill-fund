import { useMemo } from "react";
import { useReadContracts } from "wagmi";
import { ADDRESSES } from "../config/addresses";
import { vaultAbi } from "../config/abis";
import { toSettlements, type EpochStruct } from "../lib/navHistory";

const vault = { address: ADDRESSES.vault, abi: vaultAbi } as const;

/** Every past epoch, read from vault storage in one Multicall3 round trip
 * (wagmi splits it if the calldata grows). Epochs 1 … current−1 are the
 * closed ones; the open epoch comes from useFundState. */
export function useChainHistory(currentEpochId: bigint | undefined) {
  const count = currentEpochId !== undefined && currentEpochId > 1n ? Number(currentEpochId - 1n) : 0;

  const reads = useReadContracts({
    contracts: Array.from({ length: count }, (_, i) => ({
      ...vault,
      functionName: "epochs" as const,
      args: [BigInt(i + 1)] as const,
    })),
    allowFailure: false,
    query: { enabled: count > 0, refetchInterval: 60_000 },
  });

  const settlements = useMemo(
    () => (reads.data ? toSettlements(reads.data as readonly EpochStruct[]) : []),
    [reads.data],
  );

  return {
    settlements,
    isLoading: count > 0 && reads.isLoading,
    error: reads.error,
  };
}

import { useEffect } from "react";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { useQueryClient } from "@tanstack/react-query";
import type { Abi, Address, BaseError } from "viem";
import { ETHERSCAN } from "../config/addresses";

/** Loose write-call description. Extracting wagmi's own variables type
 * collapses its generics and drags in a `chain?: Chain` field that conflicts
 * with the config's literal chain id — so the boundary is typed wide on
 * purpose; `writeContract` instantiates cleanly over a wide `Abi`. */
interface WriteParams {
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
}

/** One transaction = one button + its own status line (wallet prompt →
 * pending → confirmed / error). On confirmation every query is refreshed:
 * simplest correct refresh, and cheap at this app's read volume. */
export function TxButton({
  label,
  params,
  disabled,
  disabledReason,
  variant = "primary",
  full,
  onConfirmed,
}: {
  label: string;
  params: WriteParams;
  disabled?: boolean;
  /** Tooltip when disabled — always say WHY. */
  disabledReason?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  full?: boolean;
  onConfirmed?: () => void;
}) {
  const queryClient = useQueryClient();
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries();
      onConfirmed?.();
      // Clear the confirmation after a beat so the button doesn't look stuck
      // on the previous transaction.
      const t = setTimeout(reset, 8_000);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt.isSuccess]);

  const busy = isPending || (!!hash && receipt.isLoading);
  const errorText = error ? ((error as BaseError).shortMessage ?? error.message) : null;

  return (
    <div className={full ? "tx tx-full" : "tx"}>
      <button
        className={`btn btn-${variant}`}
        disabled={disabled || busy}
        title={disabled ? disabledReason : undefined}
        onClick={() => {
          reset();
          writeContract(params);
        }}
      >
        {busy && <span className="spinner" aria-hidden="true" />}
        {isPending ? "Confirm in your wallet…" : hash && receipt.isLoading ? "Waiting for the network…" : label}
      </button>
      {receipt.isSuccess && hash && (
        <span className="tx-note ok">
          Done ·{" "}
          <a href={`${ETHERSCAN}/tx/${hash}`} target="_blank" rel="noreferrer">
            view transaction
          </a>
        </span>
      )}
      {errorText && <span className="tx-note err">{errorText}</span>}
    </div>
  );
}

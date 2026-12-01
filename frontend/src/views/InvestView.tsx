import { useState } from "react";
import { useAccount } from "wagmi";
import type { Address } from "viem";
import { ADDRESSES, ONE_SHARE } from "../config/addresses";
import { vaultAbi, usdcAbi } from "../config/abis";
import { useFundState } from "../hooks/useFundState";
import { useChainHistory } from "../hooks/useChainHistory";
import { useUserPosition, pendingPhase } from "../hooks/useUserPosition";
import { Stat } from "../components/Stat";
import { AmountInput } from "../components/AmountInput";
import { TxButton } from "../components/TxButton";
import { ConnectButton } from "../components/ConnectButton";
import { Card, Notice, Segmented } from "../components/ui";
import { fmtAgo, fmtAmount, fmtStatAmount, parseAmount } from "../lib/format";

const vault = { address: ADDRESSES.vault, abi: vaultAbi } as const;
const usdc = { address: ADDRESSES.usdc, abi: usdcAbi } as const;
const FAUCET_AMOUNT = 10_000n * ONE_SHARE; // 10,000 test USDC (6 decimals)

type Side = "deposit" | "withdraw";

/** The investor's page: one panel, Deposit or Withdraw, showing only the
 * next thing to do (place an order, wait, or collect). */
export function InvestView() {
  const { address } = useAccount();

  if (!address) {
    return (
      <div className="page narrow">
        <Card className="center">
          <h1 className="title">Invest in the fund</h1>
          <p className="muted">
            Connect a browser wallet on the Sepolia test network. Everything here uses test tokens — no real money.
          </p>
          <ConnectButton large />
        </Card>
      </div>
    );
  }
  return <Connected address={address} />;
}

function Connected({ address }: { address: Address }) {
  const fund = useFundState();
  const pos = useUserPosition(address);
  const history = useChainHistory(fund.currentEpochId);
  const [side, setSide] = useState<Side>("deposit");

  const value =
    pos.shareBalance !== undefined && fund.navPerShare !== undefined
      ? (pos.shareBalance * fund.navPerShare) / ONE_SHARE
      : undefined;
  const lastBatch = history.settlements.at(-1);

  return (
    <div className="page narrow">
      {pos.ethBalance === 0n && (
        <Notice tone="warn">
          Your wallet needs a little Sepolia ETH to pay network fees. Free faucets:{" "}
          <a href="https://cloud.google.com/application/web3/faucet/ethereum/sepolia" target="_blank" rel="noreferrer">
            Google
          </a>{" "}
          ·{" "}
          <a href="https://www.alchemy.com/faucets/ethereum-sepolia" target="_blank" rel="noreferrer">
            Alchemy
          </a>
        </Notice>
      )}

      <div className="stats stats-3">
        <Stat label="Your shares" value={fmtStatAmount(pos.shareBalance)} hint={`≈ ${fmtAmount(value)} USDC`} />
        <Stat label="Wallet" value={fmtStatAmount(pos.usdcBalance)} unit="USDC" />
        <Stat
          label="Next batch"
          value={fund.awaitingEpoch ? "Processing" : "Open"}
          hint={lastBatch ? `last one ${fmtAgo(lastBatch.at)}` : "every few hours"}
        />
      </div>

      <Card>
        <Segmented<Side>
          value={side}
          onChange={setSide}
          options={[
            { id: "deposit", label: "Deposit" },
            { id: "withdraw", label: "Withdraw" },
          ]}
        />
        {side === "deposit" ? (
          <DepositPanel address={address} fund={fund} pos={pos} />
        ) : (
          <WithdrawPanel address={address} fund={fund} pos={pos} />
        )}
      </Card>
    </div>
  );
}

type Fund = ReturnType<typeof useFundState>;
type Position = ReturnType<typeof useUserPosition>;

function DepositPanel({ address, fund, pos }: { address: Address; fund: Fund; pos: Position }) {
  const [input, setInput] = useState("");
  const amount = parseAmount(input);
  const phase = pendingPhase(pos.depositSlot, fund.currentEpochId, fund.awaitingEpoch?.id);
  const needsApproval = amount !== null && pos.usdcAllowance !== undefined && pos.usdcAllowance < amount;
  const tooMuch = amount !== null && pos.usdcBalance !== undefined && amount > pos.usdcBalance;
  const invalid = amount === null || amount === 0n || tooMuch;
  const estShares =
    amount !== null && amount > 0n && fund.navPerShare ? (amount * ONE_SHARE) / fund.navPerShare : undefined;

  return (
    <div className="panel">
      {pos.claimableDepositShares !== undefined && pos.claimableDepositShares > 0n && (
        <Notice
          tone="good"
          action={
            <TxButton
              label="Collect"
              params={{
                ...vault,
                functionName: "deposit",
                args: [pos.claimableDepositAssets ?? 0n, address, address],
              }}
            />
          }
        >
          Your deposit is ready: <strong>{fmtAmount(pos.claimableDepositShares)} shares</strong>.
        </Notice>
      )}
      {phase === "open" && pos.depositSlot && (
        <Notice
          action={
            <TxButton
              label="Cancel"
              variant="ghost"
              params={{ ...vault, functionName: "cancelDepositRequest", args: [address] }}
            />
          }
        >
          <strong>{fmtAmount(pos.depositSlot.pendingAmount)} USDC</strong> waiting for the next batch.
        </Notice>
      )}
      {phase === "settling" && pos.depositSlot && (
        <Notice tone="warn">
          <strong>{fmtAmount(pos.depositSlot.pendingAmount)} USDC</strong> is being processed.
        </Notice>
      )}

      <AmountInput value={input} onChange={setInput} unit="USDC" max={pos.usdcBalance} />
      <p className="hint">
        {tooMuch
          ? "That is more than your wallet holds."
          : estShares !== undefined
            ? `≈ ${fmtAmount(estShares)} shares at today's price`
            : "You receive shares at the price of the batch your order joins."}
      </p>

      {needsApproval ? (
        <TxButton
          full
          label="Allow the fund to use your USDC"
          disabled={invalid}
          params={{ ...usdc, functionName: "approve", args: [ADDRESSES.vault, amount ?? 0n] }}
        />
      ) : (
        <TxButton
          full
          label="Deposit"
          disabled={invalid || phase === "settling"}
          disabledReason={phase === "settling" ? "Wait until your previous deposit is processed" : undefined}
          params={{ ...vault, functionName: "requestDeposit", args: [amount ?? 0n, address, address] }}
          onConfirmed={() => setInput("")}
        />
      )}

      <div className="faucet">
        <span className="muted">Need test USDC?</span>
        <TxButton
          label="Get 10,000 USDC"
          variant="secondary"
          params={{ ...usdc, functionName: "mint", args: [address, FAUCET_AMOUNT] }}
        />
      </div>
    </div>
  );
}

function WithdrawPanel({ address, fund, pos }: { address: Address; fund: Fund; pos: Position }) {
  const [input, setInput] = useState("");
  const shares = parseAmount(input);
  const phase = pendingPhase(pos.redeemSlot, fund.currentEpochId, fund.awaitingEpoch?.id);
  const tooMuch = shares !== null && pos.shareBalance !== undefined && shares > pos.shareBalance;
  const invalid = shares === null || shares === 0n || tooMuch;
  const estUsdc =
    shares !== null && shares > 0n && fund.navPerShare !== undefined ? (shares * fund.navPerShare) / ONE_SHARE : undefined;

  return (
    <div className="panel">
      {pos.claimableRedeemShares !== undefined && pos.claimableRedeemShares > 0n && (
        <Notice
          tone="good"
          action={
            <TxButton
              label="Collect"
              params={{
                ...vault,
                functionName: "redeem",
                args: [pos.claimableRedeemShares, address, address],
              }}
            />
          }
        >
          Your withdrawal is ready: <strong>{fmtAmount(pos.claimableRedeemAssets)} USDC</strong>.
        </Notice>
      )}
      {phase === "open" && pos.redeemSlot && (
        <Notice
          action={
            <TxButton
              label="Cancel"
              variant="ghost"
              params={{ ...vault, functionName: "cancelRedeemRequest", args: [address] }}
            />
          }
        >
          <strong>{fmtAmount(pos.redeemSlot.pendingAmount)} shares</strong> waiting for the next batch.
        </Notice>
      )}
      {phase === "settling" && pos.redeemSlot && (
        <Notice tone="warn">
          <strong>{fmtAmount(pos.redeemSlot.pendingAmount)} shares</strong> are being processed.
        </Notice>
      )}

      <AmountInput value={input} onChange={setInput} unit="shares" max={pos.shareBalance} />
      <p className="hint">
        {tooMuch
          ? "That is more than you hold."
          : estUsdc !== undefined
            ? `≈ ${fmtAmount(estUsdc)} USDC at today's price`
            : "You receive USDC at the price of the batch your order joins."}
      </p>

      <TxButton
        full
        label="Withdraw"
        disabled={invalid || phase === "settling"}
        disabledReason={phase === "settling" ? "Wait until your previous withdrawal is processed" : undefined}
        params={{ ...vault, functionName: "requestRedeem", args: [shares ?? 0n, address, address] }}
        onConfirmed={() => setInput("")}
      />
    </div>
  );
}

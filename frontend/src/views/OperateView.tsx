import { useState } from "react";
import { useReadContracts } from "wagmi";
import { ADDRESSES, PRICE_SCALE } from "../config/addresses";
import { vaultAbi, oracleAbi } from "../config/abis";
import { useFundState } from "../hooks/useFundState";
import { AmountInput } from "../components/AmountInput";
import { TxButton } from "../components/TxButton";
import { Card, Notice } from "../components/ui";
import { fmtAmount, fmtBps, fmtPrice, fmtPrice18, fmtTime, parseAmount } from "../lib/format";

const vault = { address: ADDRESSES.vault, abi: vaultAbi } as const;
const oracle = { address: ADDRESSES.oracle, abi: oracleAbi } as const;

/** Back office, shown only to wallets holding MANAGER_ROLE or the oracle
 * ownership (App hides the tab otherwise). The contracts enforce the same
 * rule; this page just doesn't offer buttons that would revert. */
export function OperateView({ isManager, isOracleOwner }: { isManager: boolean; isOracleOwner: boolean }) {
  const fund = useFundState();
  const awaiting = fund.awaitingEpoch;

  const [investIn, setInvestIn] = useState("");
  const [divestIn, setDivestIn] = useState("");
  const [rateIn, setRateIn] = useState("");
  const [shockIn, setShockIn] = useState("");

  // Live preview of the batch being processed — the same conversions
  // fulfillEpoch() will run, read a few seconds earlier.
  const preview = useReadContracts({
    contracts: [
      { ...vault, functionName: "convertToShares", args: [awaiting?.totalDepositAssets ?? 0n] },
      { ...vault, functionName: "convertToAssets", args: [awaiting?.totalRedeemShares ?? 0n] },
    ],
    allowFailure: false,
    query: { enabled: !!awaiting, refetchInterval: 12_000 },
  });
  const estShares = awaiting ? preview.data?.[0] : undefined;
  const estPayout = awaiting ? preview.data?.[1] : undefined;

  // fulfillEpoch reverts unless vault cash + incoming deposits cover the payout.
  const available = fund.cash !== undefined && awaiting ? fund.cash + awaiting.totalDepositAssets : undefined;
  const shortfall =
    estPayout !== undefined && available !== undefined && estPayout > available ? estPayout - available : 0n;
  // +0.5% for accrual between this read and the transaction landing.
  const suggestedDivest =
    shortfall > 0n && fund.price !== undefined ? (shortfall * PRICE_SCALE * 1005n) / (fund.price * 1000n) : 0n;

  const investAmt = parseAmount(investIn);
  const divestAmt = parseAmount(divestIn);
  const rateVal = /^\d+$/.test(rateIn.trim()) ? BigInt(rateIn.trim()) : null;
  const shockVal = /^[+-]?\d+$/.test(shockIn.trim()) ? BigInt(shockIn.trim().replace("+", "")) : null;

  return (
    <div className="page">
      <div className="grid-2">
        {isManager && (
          <Card title="Batches">
            <dl className="kv">
              <dt>Open batch</dt>
              <dd>#{fund.openEpoch?.id.toString() ?? "—"}</dd>
              <dt>Deposits waiting</dt>
              <dd>{fmtAmount(fund.openEpoch?.totalDepositAssets)} USDC</dd>
              <dt>Withdrawals waiting</dt>
              <dd>{fmtAmount(fund.openEpoch?.totalRedeemShares)} shares</dd>
            </dl>
            <TxButton
              label="Close batch"
              variant="secondary"
              disabled={!!awaiting}
              disabledReason="Process the previous batch first"
              params={{ ...vault, functionName: "closeEpoch" }}
            />

            {awaiting && (
              <div className="subsection">
                <h3>Batch #{awaiting.id.toString()} — closed {fmtTime(awaiting.cutoffAt)}</h3>
                <dl className="kv">
                  <dt>Price now</dt>
                  <dd>{fmtPrice(fund.navPerShare, 6)} USDC</dd>
                  <dt>Shares to issue</dt>
                  <dd>≈ {fmtAmount(estShares)}</dd>
                  <dt>USDC to pay out</dt>
                  <dd>≈ {fmtAmount(estPayout)}</dd>
                </dl>
                {shortfall > 0n && (
                  <Notice
                    tone="bad"
                    action={
                      <TxButton
                        label={`Sell ${fmtAmount(suggestedDivest)} T-Bills`}
                        variant="danger"
                        params={{ ...vault, functionName: "divest", args: [suggestedDivest] }}
                      />
                    }
                  >
                    Cash is {fmtAmount(shortfall)} USDC short of the payout.
                  </Notice>
                )}
                <TxButton
                  label="Process batch"
                  disabled={shortfall > 0n}
                  disabledReason="Sell T-Bills first"
                  params={{ ...vault, functionName: "fulfillEpoch" }}
                />
              </div>
            )}
          </Card>
        )}

        {isManager && (
          <Card title="Portfolio">
            <dl className="kv">
              <dt>Cash</dt>
              <dd>{fmtAmount(fund.cash)} USDC</dd>
              <dt>T-Bills</dt>
              <dd>{fmtAmount(fund.tbillBalance)} TBILL</dd>
            </dl>
            <label className="field-label">Buy T-Bills with cash</label>
            <div className="row">
              <AmountInput value={investIn} onChange={setInvestIn} unit="USDC" max={fund.cash} />
              <TxButton
                label="Buy"
                variant="secondary"
                disabled={!investAmt}
                params={{ ...vault, functionName: "invest", args: [investAmt ?? 0n] }}
                onConfirmed={() => setInvestIn("")}
              />
            </div>
            <label className="field-label">Sell T-Bills for cash</label>
            <div className="row">
              <AmountInput value={divestIn} onChange={setDivestIn} unit="TBILL" max={fund.tbillBalance} />
              <TxButton
                label="Sell"
                variant="secondary"
                disabled={!divestAmt}
                params={{ ...vault, functionName: "divest", args: [divestAmt ?? 0n] }}
                onConfirmed={() => setDivestIn("")}
              />
            </div>
          </Card>
        )}

        {isOracleOwner && (
          <Card title="T-Bill price">
            <dl className="kv">
              <dt>Price</dt>
              <dd>{fmtPrice18(fund.price)} USDC</dd>
              <dt>Rate</dt>
              <dd>{fmtBps(fund.rateBps)} per year</dd>
              <dt>Clock</dt>
              <dd>{fund.timeScale === 1n ? "real time" : `×${fund.timeScale?.toString() ?? "—"}`}</dd>
            </dl>
            <label className="field-label">Annual rate (basis points, max 2000)</label>
            <div className="row">
              <AmountInput value={rateIn} onChange={setRateIn} unit="bps" placeholder="450" />
              <TxButton
                label="Set"
                variant="secondary"
                disabled={rateVal === null || rateVal > 2000n}
                params={{ ...oracle, functionName: "setRateBps", args: [rateVal ?? 0n] }}
                onConfirmed={() => setRateIn("")}
              />
            </div>
            <label className="field-label">Market move (basis points, ±5000)</label>
            <div className="row">
              <AmountInput value={shockIn} onChange={setShockIn} unit="bps" placeholder="-50" />
              <TxButton
                label="Apply"
                variant="danger"
                disabled={shockVal === null || shockVal === 0n || shockVal <= -5000n || shockVal > 5000n}
                params={{ ...oracle, functionName: "applyShock", args: [shockVal ?? 0n] }}
                onConfirmed={() => setShockIn("")}
              />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

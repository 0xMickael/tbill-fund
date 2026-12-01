import { useState } from "react";
import type { Settlement } from "../lib/navHistory";
import type { EpochInfo } from "../hooks/useFundState";
import { ONE_SHARE } from "../config/addresses";
import { fmtAmount, fmtPrice, fmtTime } from "../lib/format";
import { Badge } from "./ui";

const PAGE = 8;

/** Batch history, newest first: the batch collecting orders now, the one
 * being processed (if any), then every processed batch at its price. */
export function EpochTable({
  settlements,
  open,
  awaiting,
  price,
}: {
  settlements: Settlement[];
  open?: EpochInfo;
  awaiting?: EpochInfo;
  price?: bigint;
}) {
  const [all, setAll] = useState(false);
  const rows = [...settlements].reverse();
  const shown = all ? rows : rows.slice(0, PAGE);
  // Pending withdrawals are in shares; show their value at today's price.
  const approxOut = (shares: bigint) =>
    price !== undefined && shares > 0n ? `≈ ${fmtAmount((shares * price) / ONE_SHARE)}` : fmtAmount(0n);

  if (!open && rows.length === 0) return <div className="empty">No batches yet.</div>;

  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Batch</th>
              <th>Processed</th>
              <th className="num">Deposits</th>
              <th className="num">Withdrawals</th>
              <th className="num">Share price</th>
            </tr>
          </thead>
          <tbody>
            {open && (
              <tr className="row-live">
                <td>#{open.id.toString()}</td>
                <td>
                  <Badge tone="good">Collecting orders</Badge>
                </td>
                <td className="num">{fmtAmount(open.totalDepositAssets)}</td>
                <td className="num">{approxOut(open.totalRedeemShares)}</td>
                <td className="num muted">—</td>
              </tr>
            )}
            {awaiting && (
              <tr className="row-live">
                <td>#{awaiting.id.toString()}</td>
                <td>
                  <Badge tone="warn">Processing</Badge>
                </td>
                <td className="num">{fmtAmount(awaiting.totalDepositAssets)}</td>
                <td className="num">{approxOut(awaiting.totalRedeemShares)}</td>
                <td className="num muted">—</td>
              </tr>
            )}
            {shown.map((s) => (
              <tr key={s.id}>
                <td>#{s.id}</td>
                <td>{fmtTime(s.at)}</td>
                <td className="num">{fmtAmount(s.depositsIn)}</td>
                <td className="num">{fmtAmount(s.withdrawalsOut)}</td>
                <td className="num strong">{s.price !== undefined ? fmtPrice(s.price) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > PAGE && (
        <button className="link-btn" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${rows.length} batches`}
        </button>
      )}
    </>
  );
}

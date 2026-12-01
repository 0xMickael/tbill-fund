import { useFundState } from "../hooks/useFundState";
import { useChainHistory } from "../hooks/useChainHistory";
import { Stat } from "../components/Stat";
import { NavChart, type ChartPoint } from "../components/NavChart";
import { EpochTable } from "../components/EpochTable";
import { Card, Badge } from "../components/ui";
import { ONE_SHARE, PRICE_SCALE } from "../config/addresses";
import { fmtAgo, fmtAmount, fmtBps, fmtChange, fmtPrice } from "../lib/format";

/** The fund's public page: price, size, holdings, batches. Readable without
 * a wallet; no protocol vocabulary — the docs explain the machinery. */
export function OverviewView({ onInvest }: { onInvest: () => void }) {
  const fund = useFundState();
  const history = useChainHistory(fund.currentEpochId);
  const settlements = history.settlements;
  const lastBatch = settlements.at(-1);

  const nav = fund.navPerShare !== undefined ? Number(fund.navPerShare) / Number(ONE_SHARE) : undefined;
  // Shares launch at exactly 1 USDC, so the price IS the cumulative return.
  const sinceLaunch = nav !== undefined ? nav - 1 : undefined;

  const points: ChartPoint[] = settlements
    .filter((s) => s.price !== undefined)
    .map((s) => ({ t: s.at, v: Number(s.price) / Number(ONE_SHARE), label: `Batch #${s.id}` }));
  if (nav !== undefined && points.length > 0) {
    points.push({ t: Math.floor(Date.now() / 1000), v: nav, label: "Today", live: true });
  }

  const tbillValue =
    fund.tbillBalance !== undefined && fund.price !== undefined ? (fund.tbillBalance * fund.price) / PRICE_SCALE : undefined;
  const total = fund.totalAssets ?? 0n;
  const share = (part: bigint | undefined) => (part !== undefined && total > 0n ? Number((part * 1000n) / total) / 10 : 0);
  const tbillPct = share(tbillValue);
  const cashPct = total > 0n ? Math.max(0, 100 - tbillPct) : 0;

  const open = fund.openEpoch;
  const awaiting = fund.awaitingEpoch;

  return (
    <div className="page">
      <section className="hero">
        <div>
          <h1>A fund that holds US Treasury bills</h1>
          <p>Deposit test dollars and earn the T-Bill rate. Orders are collected and processed together in batches.</p>
        </div>
        <button className="btn btn-primary" onClick={onInvest}>
          Invest
        </button>
      </section>

      <div className="stats">
        <Stat
          label="Share price"
          value={fmtPrice(fund.navPerShare)}
          unit="USDC"
          hint={sinceLaunch !== undefined ? `${fmtChange(sinceLaunch)} since launch` : undefined}
          tone="good"
        />
        <Stat label="Fund size" value={fmtAmount(fund.totalAssets, 0)} unit="USDC" hint="cash and T-Bills" />
        <Stat label="Yield" value={fmtBps(fund.rateBps)} hint="per year, T-Bill rate" />
        <Stat
          label="Last batch"
          value={lastBatch ? fmtAgo(lastBatch.at) : history.isLoading ? "…" : "None yet"}
          hint={`${settlements.length} processed`}
        />
      </div>

      <Card title="Share price" aside={<span className="muted">USDC per share</span>}>
        {history.error ? (
          <div className="chart-empty">History is unavailable right now — try again in a minute.</div>
        ) : (
          <NavChart points={points} />
        )}
      </Card>

      <div className="grid-2">
        <Card title="Holdings">
          <div className="bar" role="img" aria-label={`T-Bills ${tbillPct}%, cash ${cashPct.toFixed(1)}%`}>
            <span className="bar-tbill" style={{ width: `${tbillPct}%` }} />
            <span className="bar-cash" style={{ width: `${cashPct}%` }} />
          </div>
          <dl className="legend">
            <div>
              <dt>
                <i className="swatch swatch-tbill" /> T-Bills
              </dt>
              <dd>
                {fmtAmount(tbillValue, 0)} USDC <span className="muted">· {tbillPct.toFixed(1)}%</span>
              </dd>
            </div>
            <div>
              <dt>
                <i className="swatch swatch-cash" /> Cash
              </dt>
              <dd>
                {fmtAmount(fund.cash, 0)} USDC <span className="muted">· {cashPct.toFixed(1)}%</span>
              </dd>
            </div>
          </dl>
        </Card>

        <Card title={`Next batch${open ? ` #${open.id}` : ""}`} aside={<Badge tone="good">Collecting orders</Badge>}>
          <dl className="kv">
            <dt>Deposits waiting</dt>
            <dd>{fmtAmount(open?.totalDepositAssets)} USDC</dd>
            <dt>Withdrawals waiting</dt>
            <dd>{fmtAmount(open?.totalRedeemShares)} shares</dd>
          </dl>
          <p className="muted small">
            {awaiting
              ? `Batch #${awaiting.id} is being processed.`
              : "Batches are processed automatically every few hours when orders are waiting."}
          </p>
        </Card>
      </div>

      <Card title="History">
        <EpochTable settlements={settlements} open={open} awaiting={awaiting} price={fund.navPerShare} />
      </Card>
    </div>
  );
}

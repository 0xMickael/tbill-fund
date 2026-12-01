import { useState } from "react";
import { useAccount, useSwitchChain } from "wagmi";
import { sepolia } from "wagmi/chains";
import { CHAIN_ID, ADDRESSES, ETHERSCAN, REPO } from "./config/addresses";
import { useRoles } from "./hooks/useRoles";
import { ConnectButton } from "./components/ConnectButton";
import { Notice } from "./components/ui";
import { OverviewView } from "./views/OverviewView";
import { InvestView } from "./views/InvestView";
import { OperateView } from "./views/OperateView";

type Tab = "fund" | "invest" | "manager";

export default function App() {
  const [tab, setTab] = useState<Tab>("fund");
  const { address, chainId } = useAccount();
  const roles = useRoles(address);
  const { switchChain, isPending: switching } = useSwitchChain();
  const wrongNetwork = !!address && chainId !== CHAIN_ID;
  const canManage = roles.isManager || roles.isOracleOwner;
  const current: Tab = tab === "manager" && !canManage ? "fund" : tab;

  const tabs: { id: Tab; label: string }[] = [
    { id: "fund", label: "Fund" },
    { id: "invest", label: "Invest" },
    ...(canManage ? [{ id: "manager" as const, label: "Manager" }] : []),
  ];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => setTab("fund")}>
            <span className="brand-mark" aria-hidden="true" />
            <span>
              fTBILL <small>Treasury-bill fund</small>
            </span>
          </button>
          <nav className="tabs">
            {tabs.map((t) => (
              <button key={t.id} className={current === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>
          <div className="topbar-right">
            <span className="network">Sepolia testnet</span>
            <ConnectButton />
          </div>
        </div>
      </header>

      <main className="container">
        {wrongNetwork && (
          <Notice
            tone="bad"
            action={
              <button
                className="btn btn-secondary btn-sm"
                disabled={switching}
                onClick={() => switchChain({ chainId: sepolia.id })}
              >
                {switching ? "Switching…" : "Switch to Sepolia"}
              </button>
            }
          >
            Your wallet is on another network.
          </Notice>
        )}

        {current === "fund" && <OverviewView onInvest={() => setTab("invest")} />}
        {current === "invest" && <InvestView />}
        {current === "manager" && <OperateView isManager={roles.isManager} isOracleOwner={roles.isOracleOwner} />}
      </main>

      <footer className="footer">
        <span>Runs on the Sepolia test network with test tokens — no real money.</span>
        <span className="footer-links">
          <a href={`${ETHERSCAN}/address/${ADDRESSES.vault}`} target="_blank" rel="noreferrer">
            Contracts
          </a>
          <a href={REPO} target="_blank" rel="noreferrer">
            Source code
          </a>
        </span>
      </footer>
    </>
  );
}

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { shortAddr } from "../lib/format";

/** Injected-only (MetaMask-first) connect control — design decision F7:
 * no WalletConnect modal, no external dependency. */
export function ConnectButton({ large }: { large?: boolean }) {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();

  if (isConnected && address) {
    return (
      <button className="btn btn-secondary btn-sm wallet" title="Disconnect" onClick={() => disconnect()}>
        <span className="wallet-dot" aria-hidden="true" />
        {shortAddr(address)}
      </button>
    );
  }
  return (
    <div className="connect">
      <button
        className={large ? "btn btn-primary" : "btn btn-primary btn-sm"}
        disabled={isPending}
        onClick={() => connect({ connector: connectors[0] })}
      >
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {error && large && <span className="tx-note err">No browser wallet found. Install MetaMask to continue.</span>}
    </div>
  );
}

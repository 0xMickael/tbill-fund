import { createConfig, fallback, http } from "wagmi";
import { sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { keccak256, stringToBytes } from "viem";

// The site only reads CURRENT state (contract calls aggregated into one
// eth_call by Multicall3), which every node serves. It never asks for log
// history, which providers prune (v1 broke on exactly that). So any RPC
// works, and we fall back across several: the configured key first, then
// public endpoints. No JSON-RPC batching: Alchemy's free tier rejects
// batched frames, and Multicall3 already does the aggregation.
const rpcUrls = [
  import.meta.env.VITE_RPC_URL,
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://gateway.tenderly.co/public/sepolia",
].filter((url): url is string => !!url);

// Injected-only on purpose (F7): MetaMask-first demo, no WalletConnect
// project id, no external dependency.
export const wagmiConfig = createConfig({
  chains: [sepolia],
  connectors: [injected()],
  transports: {
    [sepolia.id]: fallback(rpcUrls.map((url) => http(url))),
  },
});

/** AccessControl role ids (constants of the deployed vault). */
export const MANAGER_ROLE = keccak256(stringToBytes("MANAGER_ROLE"));
export const DEFAULT_ADMIN_ROLE = "0x0000000000000000000000000000000000000000000000000000000000000000" as const;

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}

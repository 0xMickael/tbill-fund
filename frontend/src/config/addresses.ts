// The one place that names the deployment. After a redeploy, copy the new
// addresses from contracts/broadcast/Deploy.s.sol/11155111/run-latest.json
// (the Escrow is in the vault's constructor logs, or `vault.escrow()`).
// The contracts are immutable and Etherscan-verified; addresses are public
// constants, so they live in code rather than in environment variables.

export const CHAIN_ID = 11155111; // Sepolia

export const ADDRESSES = {
  usdc: "0x848635e680cc776C2f29b369762eA0D54418e99B",
  oracle: "0x98CaF5A9d42C3A549D3926D52604DC16729A5fFE",
  tbill: "0x3cCfBDe7366dc09FC3d3b3A78ff060a572C1Be8B",
  vault: "0x64E1bDe308338b4DA559BDA56DB8eC5Cda108D16",
  escrow: "0xe5c11567Aa2D52872A5f1bFcFCb7C6BCA1273e26",
} as const;

export const ETHERSCAN = "https://sepolia.etherscan.io";
export const REPO = "https://github.com/0xMickael/tbill-fund";

/** Both tokens use 6 decimals (USDC-style), and the vault share inherits
 * them (OZ ERC4626, decimals offset 0). The oracle prices in 1e18. */
export const ASSET_DECIMALS = 6;
export const SHARE_DECIMALS = 6;
export const PRICE_SCALE = 10n ** 18n;

/** One whole share, the unit the share price is quoted against. */
export const ONE_SHARE = 10n ** BigInt(SHARE_DECIMALS);

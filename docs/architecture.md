# Architecture

How the system works, from the contracts to the website and the keeper. The
reasons behind each choice are in [decisions.md](decisions.md) (D1–D12).

```
contracts/src/
  RWAVault.sol          ERC-4626 accounting + ERC-7540 requests + batch cycle
  Escrow.sol            custody of pending and claimable funds
  NAVOracle.sol         simulated T-Bill price (rate, clock, shocks)
  mocks/TBillToken.sol  the T-Bill, with a primary market at the oracle price
  mocks/MockUSDC.sol    6-decimal test dollar with an open faucet
frontend/               React + wagmi/viem, static site
keeper/                 Node + viem script run by GitHub Actions
```

## Why the vault is asynchronous

Funds that use forward pricing collect orders until a cut-off, compute the
price per share after it, and execute every order of the period at that
price. Nobody can trade at a price they already know, so a late order cannot
profit from a move the fund has not priced yet.

ERC-4626 alone cannot express this: deposits and withdrawals execute
instantly at the current price, and its `preview*` functions promise a
quote. ERC-7540 extends it with a request lifecycle, **Pending → Claimable →
Claimed**:

| ERC-7540 specifies | Left to the implementation, and chosen here |
|---|---|
| `requestDeposit` / `requestRedeem`, and `pending*` / `claimable*` views | **When** a request becomes claimable: a cut-off (`closeEpoch`) then a settlement (`fulfillEpoch`) |
| Claims through the 4626 functions (`deposit`, `mint`, `withdraw`, `redeem`) with a `controller` argument | **At what price**: one price per batch, struck at settlement |
| All `preview*` revert; `max*` return claimable amounts | **Where pending money waits**: a separate `Escrow` contract |
| Operators (`setOperator`), events, ERC-165 ids, ERC-7575 `share()` | **Cancellation** (out of scope; [ERC-7887](https://eips.ethereum.org/EIPS/eip-7887) drafts an async version): synchronous, before the cut-off only |

OpenZeppelin ships ERC-4626 but not ERC-7540, so the 7540 and 7575
interfaces in `contracts/src/interfaces/` are transcribed from the EIPs.

## RWAVault

The vault inherits OpenZeppelin's `ERC4626` and does not reimplement it ([D1]):

| Concern | Source |
|---|---|
| Share token `fTBILL`, `convertToShares` / `convertToAssets`, inflation-attack offset | OpenZeppelin, unchanged |
| `totalAssets()` = cash + T-Bill balance × oracle price | override ([D3]) |
| `deposit` / `mint` / `withdraw` / `redeem` become claims; `preview*` revert; `max*` = claimable | override, as ERC-7540 requires |
| Requests, views, operators, `share()` | new: the ERC-7540 / 7575 surface |
| `closeEpoch`, `fulfillEpoch`, `invest`, `divest`, cancels | new: the fund's own policy |

### The batch cycle

```
   ┌─────────┐  closeEpoch()   ┌────────┐  fulfillEpoch()  ┌───────────┐
   │  OPEN   │ ──────────────► │ CLOSED │ ───────────────► │ FULFILLED │
   └─────────┘  cut-off:       └────────┘  one price,       └───────────┘
   requests,    orders binding,            whole batch      claims
   cancels      next batch opens           settled at once
```

- The state is derived, not stored: open if `id == currentEpochId`, closed if
  `cutoffAt != 0 && fulfilledAt == 0`, fulfilled if `fulfilledAt != 0`.
- At most one batch waits for settlement: `closeEpoch` reverts until the
  previous one is fulfilled.
- `requestId == epochId`. ERC-7540 requires requests that share an id to
  become claimable together at the same rate; one settlement transaction at
  one price satisfies that by construction.

### Requests and cancellation

`requestDeposit(assets, controller, owner)` moves USDC from `owner` to the
escrow. `requestRedeem(shares, controller, owner)` moves shares to the escrow
without burning them: they stay in `totalSupply()` until settlement, so the
batch price still counts them as outstanding.

Each controller has one pending slot per direction ([D4]). New requests add to
it while its batch is open. A request reverts if the slot sits in the closed,
unsettled batch, and a slot whose batch has settled is first rolled into the
claimable ledger. `cancelDepositRequest` / `cancelRedeemRequest` refund the
full pending amount, only while the batch is open ([D7]).

### `fulfillEpoch()`, in order

The price is struck before any of the batch's money moves:

1. **Strike.** Read `convertToShares(totalDepositAssets)` and
   `convertToAssets(totalRedeemShares)` on the pre-settlement state.
   `totalAssets()` cannot see the escrowed deposits; `totalSupply()` still
   includes the escrowed redeem shares.
2. **Settle.** Mint the new shares to the escrow, burn the redeemed shares,
   pull the deposit USDC into the fund, push the payout USDC to the escrow.
3. **Record** `sharesMinted`, `assetsSetAside` and `fulfilledAt` on the
   epoch. These stored results are what every later per-user claim is
   computed from, and what the website reads.

Deposits and withdrawals of the same batch net out: only the difference
moves the portfolio. If cash plus incoming deposits cannot cover the payout,
the last transfer reverts and the manager must sell T-Bills first (`divest`).
This is the only place shares are minted or burned.

### Lazy settlement and claims

Settlement never loops over users. A controller's share of the batch is
computed at their next interaction, pro rata against the recorded batch
result: `userShares = userAssets × sharesMinted / totalDepositAssets`,
rounded down. Rounding dust (under 1 wei per user per batch) stays in the
escrow. Views simulate this roll, so balances look settled as soon as
`fulfillEpoch` lands.

| Claim | Pays | Rounding |
|---|---|---|
| `deposit(assets, receiver, controller)` | shares | shares out rounded down |
| `mint(shares, receiver, controller)` | shares | assets consumed rounded up |
| `withdraw(assets, receiver, controller)` | USDC | shares consumed rounded up |
| `redeem(shares, receiver, controller)` | USDC | USDC out rounded down |

Rounding always favours the fund; a full claim takes the exact remaining
amounts, so nothing is stranded. `supportsInterface` reports the four EIP ids
for ERC-7540 operators, async deposit, async redemption and ERC-7575.

## NAVOracle, Escrow and the mocks

**NAVOracle** prices one TBILL in USDC (1e18 fixed point), starting at 1.
The price grows by simple interest between checkpoints, and every owner
action checkpoints first. The owner can set the rate (≤ 20%), the clock
(`setTimeScale`, ≤ 1e6) and one-off price shocks (±50%). The live deployment
runs at 450 bps in real time.

**Escrow** has one function, `transferTo`, callable only by the vault that
deployed it. Because pending money lives at a different address,
`totalAssets()` cannot count it ([D9]).

**TBillToken** sells and buys back TBILL at the oracle price. At redemption
it pays principal plus accrued interest, minting the interest as new USDC:
that is where the simulation's yield comes from. **MockUSDC** is a
6-decimal token with an open `mint`, used as the faucet.

## Website

A static React site (wagmi + viem) on Render, with no backend. It reads only
**current state**: fund figures, the open batch, and every past batch's
`epochs(i)` struct, aggregated into one `eth_call` by Multicall3. Each
settled batch's price is derived from its recorded ratio (deposits ÷ shares
issued, or payout ÷ shares redeemed), which matches the price struck on
chain to about 1e-6.

It never reads event logs. Version 1 replayed events from the deployment
block, and broke when public RPC nodes stopped serving old logs ([D12]). Reads
go to the configured RPC key first, then fall back to two public endpoints.

Three tabs: **Fund** (price, size, holdings, batch history) for any visitor,
**Invest** (faucet, deposit, withdraw, collect) for a connected wallet, and
**Manager**, shown only to a wallet holding `MANAGER_ROLE` or the oracle
ownership. The contracts enforce the same rules; the interface only hides
buttons that would revert.

## Keeper

`keeper/keeper.mjs` runs from a GitHub Actions schedule with its own key,
which holds `MANAGER_ROLE` and nothing else. Each run reads the vault and
does at most one settlement:

1. if a batch is closed and waiting, sell T-Bills if cash cannot cover the
   payout (plus a 0.2% margin for accrual), then settle it;
2. otherwise, if the open batch has requests, close it and settle it the
   same way;
3. after settling, invest cash above a 5% reserve into T-Bills.

Empty batches cost nothing: no request, no transaction. The cron asks for a
run every 30 minutes; GitHub's free scheduler delivered one every ~5 hours
(median, October–November 2026). GitHub also disables a schedule after 60
days without a commit; a request made meanwhile waits in escrow, cancellable,
until someone settles it. With the `MANAGER_ROLE`, the keeper can delay
batches or move cash in and out of T-Bills at the oracle price; it cannot set
prices or touch investors' funds.

## Deployment (Sepolia)

**v2**, deployed 2026-12-01 (block 12250611). All five contracts are
verified on Etherscan.

| Contract | Address |
|---|---|
| RWAVault (`fTBILL`) | [`0x64E1bDe308338b4DA559BDA56DB8eC5Cda108D16`](https://sepolia.etherscan.io/address/0x64E1bDe308338b4DA559BDA56DB8eC5Cda108D16) |
| Escrow | [`0xe5c11567Aa2D52872A5f1bFcFCb7C6BCA1273e26`](https://sepolia.etherscan.io/address/0xe5c11567Aa2D52872A5f1bFcFCb7C6BCA1273e26) |
| NAVOracle (450 bps, real time) | [`0x98CaF5A9d42C3A549D3926D52604DC16729A5fFE`](https://sepolia.etherscan.io/address/0x98CaF5A9d42C3A549D3926D52604DC16729A5fFE) |
| TBillToken | [`0x3cCfBDe7366dc09FC3d3b3A78ff060a572C1Be8B`](https://sepolia.etherscan.io/address/0x3cCfBDe7366dc09FC3d3b3A78ff060a572C1Be8B) |
| MockUSDC | [`0x848635e680cc776C2f29b369762eA0D54418e99B`](https://sepolia.etherscan.io/address/0x848635e680cc776C2f29b369762eA0D54418e99B) |

| Account | Role |
|---|---|
| `0x15fa6cC8305c8678B32604720DD1a603c818297C` | deployer: admin, manager and oracle owner (one demo key) |
| `0xF8a7b6B81075B42802cBCE7351a69F5003D92295` | keeper: `MANAGER_ROLE` only |

**v1**, deployed 2026-07-10 (vault
[`0x925B…aa9C`](https://sepolia.etherscan.io/address/0x925B7c0cbfd74E7CBAE348541C629EC1ff33aa9C)),
ran its oracle at ×1440 and is no longer operated. Both deployment records
are in `contracts/broadcast/`.

To redeploy: import a key into an encrypted Foundry keystore
(`cast wallet import <name> --interactive`), fill `contracts/.env` from
`.env.example`, then from `contracts/`:

```sh
forge script script/Deploy.s.sol --rpc-url sepolia --account <name> --broadcast --verify
cast send <vault> "grantRole(bytes32,address)" $(cast keccak MANAGER_ROLE) <keeper> --rpc-url sepolia --account <name>
```

Then update the addresses in `frontend/src/config/addresses.ts` and
`keeper/keeper.mjs`.

## Hosting and keys

- **Website**: static site on Render, rebuilt on every push to `main`. Its
  RPC key (`VITE_RPC_URL`) ships in the public bundle by design: read-only,
  on a testnet.
- **Keeper**: its private key and its own RPC key live in GitHub Actions
  secrets, so the website's key and the settlement path cannot break each
  other.
- **Deployer**: an encrypted Foundry keystore, never a plaintext key.

[D1]: decisions.md#d1--one-vault-on-openzeppelins-erc-4626-minimal-overrides
[D3]: decisions.md#d3--portfolio-cash-plus-a-mock-t-bill-priced-by-an-oracle
[D4]: decisions.md#d4--batches-settled-in-o1-per-user-amounts-computed-lazily
[D7]: decisions.md#d7--cancellation-immediate-only-while-the-batch-is-open
[D9]: decisions.md#d9--requestid--epochid-custody-in-a-separate-escrow
[D12]: decisions.md#d12--the-website-reads-state-never-history-v2

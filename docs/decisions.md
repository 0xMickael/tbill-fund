# Design decisions

Each decision, the alternatives considered and the reason. D1–D10 were made
before any code was written (July 2026); D11 and D12 came with the v2
redeploy (December 2026). [architecture.md](architecture.md) describes how
the result works.

**Goals**: model a forward-priced settlement cycle (cut-off, then one price
for the whole batch); give no timing advantage inside a batch; build on
standards (OpenZeppelin ERC-4626, ERC-7540 and ERC-7575 as specified).

**Non-goals**: partial fills, fees, KYC or transfer restrictions,
multi-asset pools, permissionless settlement (see *Possible evolutions*).

## D1 — One vault on OpenZeppelin's ERC-4626, minimal overrides

One contract inherits OpenZeppelin `ERC4626` and adds the ERC-7540 layer. The
share token, conversion math and inflation-attack offset are never
reimplemented. Entry points are overridden only where ERC-7540 requires it:
`deposit`/`mint`/`withdraw`/`redeem` become claims, `preview*` revert,
`max*` report claimable amounts.

*Rejected:* separate sync and async vaults (splits accounting for no
benefit); a custom 4626 (reimplementing an audited standard adds risk and
proves nothing).

## D2 — Both directions asynchronous

Deposits and redemptions both go through request → settlement → claim.
Forward pricing in both directions is what prevents dilution: nobody
transacts at a price they could see in advance.

*Rejected:* instant deposits with async redemptions. Easier to enter, but a
depositor could time entries around discrete price moves.

## D3 — Portfolio: cash plus a mock T-Bill priced by an oracle

The vault holds USDC and a mock T-Bill whose price comes from `NAVOracle`;
`totalAssets() = cash + tbillBalance × price`. The manager invests idle cash
and sells T-Bills to fund redemptions, both at the oracle price. The mock
issuer pays principal plus accrued interest at redemption, minting the
interest as USDC: the yield has a visible source. TBILL uses 6 decimals like
USDC, so every conversion is one multiplication by the price.

*Rejected:* a virtual accrual index (yield appears from nowhere and the
balance stops being the source of truth); a price-per-share oracle (bypasses
the 4626 accounting of [D1]).

## D4 — Batches settled in O(1), per-user amounts computed lazily

Requests add up per batch (`totalDepositAssets`, `totalRedeemShares`).
Settlement prices the whole batch in one step; each user's share is computed
later, at their next interaction, from the recorded batch result. One price
per batch then holds by construction, and settlement has no loop a spammer
could grow.

Consequence: one pending slot per user and direction. A new request first
rolls a settled slot into the claimable ledger; it reverts while the slot
sits in the closed, unsettled batch, a short window.

*Rejected:* a per-request FIFO queue (settlement in O(n), and one price per
batch stops being structural once settlement spans transactions).

## D5 — Two phases: open → closed → fulfilled

`closeEpoch()` is the cut-off: the batch's orders become binding and the
next batch opens immediately. `fulfillEpoch()` settles it at the price of
that moment. The next cut-off reverts until the previous batch is settled,
so at most one batch waits. Closing an empty batch is allowed.

*Rejected:* close and settle in one step (cancellation would stay open until
the last second, unsafe with price shocks); time-based automatic cut-offs
(the cycle is the manager's call).

## D6 — One price for both sides of a batch

A single `fulfillEpoch()` prices deposits and redemptions with one read and
nets them: subscription cash pays redemptions, only the difference moves the
portfolio. Two transactions would read two prices (the price accrues with
time) and move value between the two sides of the same batch.

## D7 — Cancellation: immediate, only while the batch is open

`cancelDepositRequest` / `cancelRedeemRequest` refund the full pending
amount while the batch is open; after the cut-off the order is binding.
ERC-7540 leaves cancellation out of scope, and the draft
[ERC-7887](https://eips.ethereum.org/EIPS/eip-7887) defines an asynchronous
version for settlements that are in flight across systems. Settlement here
is one transaction on one chain, so a synchronous cancel is safe. The
divergence is deliberate.

## D8 — The cycle is driven by a role, not by the contracts

There is no on-chain minimum batch duration: the manager decides when to
cut off and settle. The oracle exposes a rate, a clock factor and one-off
price shocks. A shock landing between cut-off and settlement hits orders
that are already binding, which is the point of a cut-off.

Operationally, a dedicated keeper key holding `MANAGER_ROLE` turns the cycle
from GitHub Actions when requests are waiting, so the demo settles
unattended; the manager can still settle by hand.

## D9 — `requestId = epochId`, custody in a separate escrow

ERC-7540 allows fungible requests: *"all Requests with the same `requestId`
MUST transition from Pending to Claimable at the same time and receive the
same exchange rate"*. The batch design satisfies it, so the request id is
the batch id. All pending and claimable funds sit in an `Escrow` that only
the vault can move. `totalAssets()` then cannot count pending money, which
removes the bug class where depositors' own cash inflates the price they
pay.

*Rejected:* keeping pending funds in the vault and subtracting them (every
price computation must remember to subtract; one miss leaks value).

## D10 — Roles

| Role | Holder | Powers |
|---|---|---|
| `MANAGER_ROLE` | fund manager, and the keeper | `closeEpoch`, `fulfillEpoch`, `invest`, `divest` |
| `DEFAULT_ADMIN_ROLE` | deployer | grant and revoke roles |
| Oracle owner | deployer (one demo key) | rate, clock, shocks |
| ERC-7540 operator | any address a user approves | act on that user's requests |

The manager chooses *when* the cycle turns, never the price: that comes from
the oracle and the vault's accounting. ERC-7540 reserves "operator" for
user-level delegation, hence the name `MANAGER_ROLE`.

## D11 — Real-time clock for a long-lived deployment *(v2)*

v1 ran the oracle at ×1440 (one minute = one day) so yield was visible
during a short visit. Simulated time accumulates for as long as a deployment
lives: after four months the T-Bill traded at 25× par, about 540 simulated
years, and every figure on the site was meaningless. A long-lived demo needs
a clock it can keep, so v2 deploys at ×1. Frequent batches, not a fast
clock, keep the cycle visible. `setTimeScale` remains available to the
oracle owner.

*Rejected:* ×2 or ×24 (still drifts; shows nothing more during a visit;
makes the displayed 4.5% wrong); lowering v1's clock in place (the 25× price
would remain).

## D12 — The website reads state, never history *(v2)*

v1 rebuilt its price chart by replaying every event since deployment
through public RPC nodes. Four months later, one of the two endpoints was
paid-only for Sepolia and the other pruned logs older than about 75 days,
so the chart failed entirely. Every node must serve current state, and the
vault already stores each batch's inputs, outputs and settlement time. The
site now reads `epochs(i)` for all past batches in one multicall and derives
each batch's price from its recorded ratio. Between two batches the chart
draws a straight line, which is what the price does in real time while
holdings are unchanged.

*Rejected:* switching to RPC endpoints that still serve old logs (same
fragility, later); an indexer (infrastructure to run for a demo).

## Possible evolutions

Partial settlement when liquidity is short; asynchronous cancellation per
ERC-7887; permissionless settlement after a timeout (manager liveness); fees;
KYC and transfer restrictions; multi-asset ERC-7575 shares; two pending
slots per user.

[D1]: #d1--one-vault-on-openzeppelins-erc-4626-minimal-overrides

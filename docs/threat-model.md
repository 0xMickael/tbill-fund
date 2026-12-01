# Threat model

Scope: the contracts (`RWAVault`, `Escrow`, `NAVOracle`, mocks) and the
operated demo around them (keeper, website, RPC keys). This is a testnet
simulation: some trust assumptions are deliberate simplifications. Each
threat says whether it is ruled out by construction, mitigated or accepted,
and the last section lists what production would change.

## Actors

| Actor | Trusted for | Powers |
|---|---|---|
| Investor | nothing (the adversary of interest) | request, cancel before cut-off, claim, approve operators |
| ERC-7540 operator | by its controller only | act on that controller's requests |
| Manager (`MANAGER_ROLE`) | liveness and timing, **not** prices | `closeEpoch`, `fulfillEpoch`, `invest`, `divest` |
| Keeper | same as the manager | `MANAGER_ROLE` only, key in GitHub Actions secrets |
| Oracle owner | everything about the price | rate, clock, shocks (stands in for a fund's price feed) |
| Admin | role management | grant and revoke roles |

## Threats and mitigations

### T1 — Timing inside a batch

The core threat: a user requests late, after watching the price move, to get
a better rate than earlier requesters. *Structural:* one price per batch,
struck at settlement, applied pro rata to the whole batch ([D4], [D6]). No
code path can price two requests of the same batch differently. Fuzzed as
[I1].

### T2 — Pending cash inflating the price

Deposits waiting in the vault would count in `totalAssets()` and raise the
price their own depositors pay. *Structural:* pending funds sit in the
escrow, which `totalAssets()` cannot see ([D9]). Checked by [I6].

### T3 — Rounding leaks

Per-user splits pay out more than the batch produced. *Mitigation:* every
division rounds in the fund's favour, and user shares are pro rata against
the recorded batch result, so the sum never exceeds the batch ([I2]). Dust
stays in the escrow, under 1 wei per user per batch.

### T4 — Cancelling to dodge a loss

The price drops and a user cancels so that committed investors absorb it.
*Mitigation:* cancels revert after the cut-off, so shocks between cut-off
and settlement hit binding orders ([D5], [D7]). *Accepted:* before the
cut-off, cancelling is free. That is the purpose of an open batch.

### T5 — Manager discretion

The manager times the cycle, or stops turning it. *Accepted:* the role
controls timing, not price. A closed batch that is never settled keeps its
pending funds locked until it is.

### T6 — Inflation attack

A donation skews the first exchange rate. *Mitigation:* OpenZeppelin's
virtual-share offset ([D1]), and batch pricing means an attacker cannot
target one victim's order. Unit-tested.

### T7 — Direct donations

Tokens sent straight to the vault raise the price for every holder between
batches: a gift, with no discrimination possible inside a batch. *Accepted.*

### T8 — Reentrancy

The demo tokens have no transfer hooks. Defence in depth anyway:
checks-effects-interactions ordering, and `nonReentrant` on every function
that moves funds.

### T9 — Denial of service

No unbounded loops: settlement is O(1) whatever the number of requests
([D4]), and each user has one slot per direction. *Accepted:* anyone can
make a request on behalf of any `controller` (a standard ERC-7540 pattern),
which occupies that controller's slot until its next interaction. The cost
falls on the sender.

### T10 — The price feed

The oracle owner is trusted to set the price. For a real fund this is the
most critical surface. *Accepted for the demo:* the oracle has no staleness
or deviation checks.

### T11 — Escrow custody

Only the vault can move escrowed funds, and the escrow has no other
function. Its balances must equal what is owed exactly ([I4]).

## The operated demo

- **One demo key.** The deployer is admin, manager and oracle owner at once.
  Accepted for a demo.
- **Keeper key.** A hot key in GitHub Actions secrets, assumed leakable. It
  holds `MANAGER_ROLE` only, so a thief can delay batches or move cash in
  and out of T-Bills at the oracle price, never set prices or take funds.
  Recovery is one `revokeRole`. The job installs dependencies with
  `--ignore-scripts`.
- **Website RPC key.** Ships in the public bundle by design (static site, no
  backend). Read-only on a testnet: what is at risk is a free-tier quota. The
  keeper uses a separate key, so neither can break the other.
- **RPC providers.** *v1 accepted this risk for its event replay, and it
  happened:* by November 2026 the public endpoints no longer served the July
  logs, and the price chart failed. v2 reads only current state, which every
  node serves, with fallbacks across three endpoints ([D12]). The remaining
  dependency is on any RPC answering at all.
- **Open faucet.** Minting huge amounts of test USDC dilutes no one, since
  deposits are priced at the batch price; it only makes the fund size look
  odd.
- **Wallet warnings.** The test token uses the USDC symbol at a non-Circle
  address, and the site is a young subdomain of a free host, so wallets may
  warn users. Accepted for a testnet demo, and stated in the README.

## What production would change

1. **Price feed** ([T10]): signed feed from the fund's administrator, with
   staleness and deviation bounds and a dispute window.
2. **Cycle liveness** ([T5]): scheduled cut-offs or permissionless settlement
   after a timeout; manager behind a multisig or timelock.
3. **Key separation** ([one demo key](#the-operated-demo)): distinct admin,
   manager and oracle keys on hardware, keeper key rotation.
4. **The asset side**: real USDC, and transfer restrictions if the share is a
   regulated security.
5. **Data layer**: an indexer, if the site ever needs history beyond what
   the contracts store.

[D1]: decisions.md#d1--one-vault-on-openzeppelins-erc-4626-minimal-overrides
[D4]: decisions.md#d4--batches-settled-in-o1-per-user-amounts-computed-lazily
[D5]: decisions.md#d5--two-phases-open--closed--fulfilled
[D6]: decisions.md#d6--one-price-for-both-sides-of-a-batch
[D7]: decisions.md#d7--cancellation-immediate-only-while-the-batch-is-open
[D9]: decisions.md#d9--requestid--epochid-custody-in-a-separate-escrow
[D12]: decisions.md#d12--the-website-reads-state-never-history-v2
[I1]: testing.md#the-nine-invariants
[I2]: testing.md#the-nine-invariants
[I4]: testing.md#the-nine-invariants
[I6]: testing.md#the-nine-invariants
[T5]: #t5--manager-discretion
[T10]: #t10--the-price-feed

# Testing

The nine properties the system must keep, and how the Foundry suite checks
them. Where possible a property holds by construction (one price per batch,
pending funds in a separate escrow), and the tests verify that the
construction delivers it.

```sh
cd contracts && forge test
```

74 unit tests and one fuzzed invariant campaign with three global
properties. `forge test` reports 75 tests: recent Foundry versions count an
invariant suite as one test.

## The nine invariants

| # | Property | Checked by |
|---|---|---|
| **I1** | Every request of a batch converts at the same rate, whenever it was placed in the batch | the campaign, pairwise at every settlement |
| **I2** | The sum of individual entitlements never exceeds what the batch produced; dust is under 1 wei per user | the campaign, at every settlement and globally |
| **I3** | Settling a batch neither dilutes nor enriches existing holders, beyond rounding that favours them | the campaign, around every settlement; plus a fuzzed unit test over random batch mixes |
| **I4** | The escrow holds **exactly** pending deposits + unclaimed payouts + dust, in USDC and in shares | global invariant `invariant_I4_escrowSolvencyExact` |
| **I5** | Share supply changes only inside `fulfillEpoch()`, by exactly minted − redeemed | the campaign, around every action |
| **I6** | Requests, cancels and claims never move the share price | the campaign, around every action |
| **I7** | No controller can extract more than it was entitled to, across any order of actions | global invariant `invariant_I7_noDoubleClaim` |
| **I8** | Privileged functions are unreachable without the right role | a unit matrix of 14 tests |
| **I9** | One open batch, at most one closed, transitions in order, settled results never change | global invariant `invariant_I9_epochStateMachine`, plus unit tests on each illegal transition |

[I4] is an equality, not a `≥`: drift in either direction means a leak or a
double count, so the test accounting tracks rounding dust on both sides.

## The invariant campaign

`test/invariant/Handler.sol` drives 14 random actions: both requests, both
cancels, the four claim functions, cut-off, settlement, time jumps of up to
6 hours, price shocks of ±20%, `invest` and `divest`. It runs 64 sequences
of 128 calls.

- **Every revert is a failure** (`fail-on-revert = true`). The handler skips
  actions whose preconditions do not hold, so a revert that reaches the
  runner is a finding, and the campaign cannot pass by reverting quietly.
- **The expected values are measured, not recomputed.** Entitlements are the
  change in the vault's own `max*` views across `fulfillEpoch()`, never a
  copy of the vault's formulas. Copying a formula would only prove that a bug
  is reproducible.
- **The test oracle runs at ×1440**, unlike the live deployment. Each time
  jump then moves the price a lot more, which puts more pressure on rounding
  and price continuity.

## Suite map

| File | Tests | Focus |
|---|---|---|
| `unit/RequestLifecycle.t.sol` | 21 | requests and cancels in every batch state, the closed-batch window, automatic rolls, price isolation |
| `unit/Claims.t.sol` | 18 | full and partial claims, rounding per function, claims across batches settled at different prices, fuzzed claim splits |
| `unit/EpochLifecycle.t.sol` | 14 | legal and illegal transitions, empty batches, netting, the cash shortfall until `divest`, fuzzed price continuity |
| `unit/AccessControlMatrix.t.sol` | 14 | [I8]: roles, escrow, oracle, operators and allowances |
| `unit/ERC165.t.sol` | 4 | the four EIP interface ids, `share() == vault` |
| `unit/InflationAttack.t.sol` | 3 | first-depositor attack and donations under the OpenZeppelin offset |
| `invariant/RWAVault.invariants.t.sol` | 1 suite | [I4], [I7], [I9] globally; [I1], [I2], [I3], [I5], [I6] asserted inside the handler |

CI runs `forge fmt --check`, `forge build --sizes` and `forge test` on every
push, with Foundry pinned to v1.9.0.

[I1]: #the-nine-invariants
[I2]: #the-nine-invariants
[I3]: #the-nine-invariants
[I4]: #the-nine-invariants
[I5]: #the-nine-invariants
[I6]: #the-nine-invariants
[I7]: #the-nine-invariants
[I8]: #the-nine-invariants
[I9]: #the-nine-invariants

# Contracts

The Foundry project behind [tbill-fund](../README.md).

```sh
forge build --sizes
forge test          # 74 unit tests + the invariant campaign (reported as 75)
forge fmt --check
```

OpenZeppelin Contracts v5.2.0 and forge-std are pinned as submodules in
`lib/` (clone with `--recurse-submodules`). Keep the optimizer settings in
`foundry.toml`: without them, `RWAVault` exceeds the EIP-170 contract size
limit and cannot be deployed.

`script/Deploy.s.sol` deploys the full stack; the steps and the live
addresses are in [docs/architecture.md](../docs/architecture.md#deployment-sepolia).

The sources in `src/` are exactly what is verified on Etherscan, so their
comments still use the documentation's earlier file names:
`contracts-tour.md` is now [architecture.md](../docs/architecture.md),
`design-decisions.md` is [decisions.md](../docs/decisions.md), and
`invariants-and-testing.md` is [testing.md](../docs/testing.md).

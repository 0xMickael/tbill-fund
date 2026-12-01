# tbill-fund

[![CI](https://github.com/0xMickael/tbill-fund/actions/workflows/ci.yml/badge.svg)](https://github.com/0xMickael/tbill-fund/actions/workflows/ci.yml)

A small tokenized fund that holds simulated US Treasury bills, running on the Sepolia test network. Investors deposit test dollars, their orders wait for a cut-off, and each batch settles at one price set after it.

**Live demo: [tokenized-tbill.onrender.com](https://tokenized-tbill.onrender.com)**

![One deposit through a batch: request, cut-off, settlement at one price, claim](docs/demo.gif)

*One deposit through a batch. The cut-off and the settlement are triggered by hand from the Manager tab here; on the live site the keeper does it.*

I started this project to learn Solidity through the token-vault standards: ERC-4626 and its asynchronous extension, ERC-7540. Asynchronous vaults led me to how investment funds take orders: cut-offs, forward pricing, settlement. The result is a learning simulation of those settlement mechanics, inspired by the forward pricing that mutual funds use ([SEC Rule 22c-1](https://www.ecfr.gov/current/title-17/chapter-II/part-270/section-270.22c-1)). It does not model any real product.

## What it does

- **Batches.** Deposit and withdrawal requests collect in an open batch and can be cancelled until the cut-off. After it they are binding, and the whole batch settles in one transaction at one price for everyone: placing an order earlier or later in the same batch changes nothing.
- **A portfolio.** The fund holds cash and a mock T-Bill whose price grows at 4.5% a year, in real time. It buys T-Bills with idle cash and sells them when withdrawals exceed the cash it holds.
- **Segregated custody.** Money waiting for a batch sits in a separate escrow contract, so it can never count in the price its own depositors pay.
- **Operation.** A keeper bot on GitHub Actions processes batches when orders are waiting. The website reads everything from the chain, with no backend.

Left out on purpose: fees, KYC, partial fills, a real price feed, and real assets. The [threat model](docs/threat-model.md) lists what production would need instead.

## How it works

```text
  request ──▶ open batch ──cut-off──▶ closed batch ──settle at one price──▶ claim
  (escrow)    cancellable             binding                              shares or USDC
```

`RWAVault` inherits OpenZeppelin's ERC-4626 unchanged for share accounting. On top of it, the ERC-7540 request flow and everything the standard leaves open are my own code: the batch cycle, the pricing order and the custody. [docs/architecture.md](docs/architecture.md) walks through it.

## Try it

On the [live site](https://tokenized-tbill.onrender.com), the Fund page needs no wallet. To invest, connect MetaMask on Sepolia (you need a little Sepolia ETH for fees, free from [Google's faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) or [others](https://ethereum.org/developers/docs/networks/#sepolia)), click **Get 10,000 USDC**, then **Deposit**. The keeper processes the batch within a few hours, then **Collect** your shares.

Wallets may show a warning: the test token uses the USDC symbol at an address that is not Circle's.

To run the tests (requires [Foundry](https://getfoundry.sh)):

```sh
git clone --recurse-submodules https://github.com/0xMickael/tbill-fund
cd tbill-fund/contracts && forge test
```

## Tests

74 unit tests cover the request, batch and claim lifecycles, an access-control matrix and an inflation attack. A fuzzed invariant campaign checks nine properties after every random action, such as "one price per batch", "the escrow holds exactly what it owes" and "no claim twice". `forge test` reports 75 because it counts the campaign as one test. CI runs the formatter, size limits, tests and the frontend build on every push. See [docs/testing.md](docs/testing.md).

## What I learned

- **State outlives history.** The first version drew its price chart by replaying contract events from public RPC nodes. Within four months, one went paid and the other was pruning logs older than about 75 days. The contract already stored each batch's result, so the site now reads state instead.
- **An accelerated clock does not belong in a long-lived demo.** Version 1 ran time 1,440× faster so yield showed up during a visit. After four months the T-Bill traded at 25× par, about 540 simulated years. Version 2 runs in real time.
- **A standard specifies an interface, not a design.** ERC-7540 defines how requests look from outside. When a request is fulfilled, at what price, and where pending money waits are left to the implementation, and that is where most of the work went.

## Documentation

| Document | Content |
|---|---|
| [docs/architecture.md](docs/architecture.md) | The contracts, the batch cycle, the website and the keeper, and the deployed addresses |
| [docs/decisions.md](docs/decisions.md) | Each design decision, the alternatives considered and why |
| [docs/testing.md](docs/testing.md) | The nine invariants and how the suite checks them |
| [docs/threat-model.md](docs/threat-model.md) | Actors, threats, accepted risks and what production would change |

## Feedback

This is a testnet simulation with mock assets and a trusted demo price feed. It has not been audited. If you spot an error or would design something differently, please [open an issue](https://github.com/0xMickael/tbill-fund/issues).

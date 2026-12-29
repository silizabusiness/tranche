<p align="center"><img src="media/readme-hero.jpg" alt="Tranche live app: verifiable baskets of Four.meme and Stock Meme tokens" width="100%"></p>

<p align="center"><strong>Seal the basket, prove the policy, open one tranche: verifiable baskets of Four.meme and Stock Meme tokens with selective disclosure.</strong></p>

<p align="center">
  <a href="https://silizabusiness.github.io/tranche/"><img src="https://img.shields.io/badge/Live_demo-0ea5e9?style=for-the-badge" alt="Live demo"></a>
  <a href="https://github.com/silizabusiness/tranche/releases/download/v1.0.0/tranche-demo.mp4"><img src="https://img.shields.io/badge/Video-Watch_demo_MP4-e11d48?style=for-the-badge" alt="Demo video"></a>
  <a href="https://testnet.bscscan.com/tx/0x1a9832f79a470f48896e9362470541e9607e3ab5a0db55340f438492b85640e2"><img src="https://img.shields.io/badge/BSC_testnet_anchor-2dd4bf?style=for-the-badge" alt="BSC testnet anchor"></a>
</p>

**Demo video:** [https://github.com/silizabusiness/tranche/releases/download/v1.0.0/tranche-demo.mp4](https://github.com/silizabusiness/tranche/releases/download/v1.0.0/tranche-demo.mp4)

### Verify in 30 seconds

| # | Check | Open | What you should see |
|---|---|---|---|
| 1 | Live app | [silizabusiness.github.io/tranche](https://silizabusiness.github.io/tranche/) | Basket builder, selective proofs, auditor verification and the OpenFour network view |
| 2 | Anchor on BSC Testnet | [tx 0x1a98…40e2](https://testnet.bscscan.com/tx/0x1a9832f79a470f48896e9362470541e9607e3ab5a0db55340f438492b85640e2) | The demo basket Merkle root and policy hash written in the calldata with the `TRANCHE1:` prefix (block 151,113,100) |
| 3 | Anchor record | [evidence/anchor.json](https://github.com/silizabusiness/tranche/blob/main/evidence/anchor.json) | Transaction hash, block, root, policy hash and exact calldata |
| 4 | Pitch deck (PDF) | [tranche-pitch-deck.pdf](https://silizabusiness.github.io/tranche/profile/tranche-pitch-deck.pdf) | The submission deck |

---

# Tranche — Verifiable baskets of Four.meme and Stock Meme tokens

**BNB Privacy Hackathon · Track Four.meme: Private Moves, Public Memes**

[![License](https://img.shields.io/badge/license-Apache--2.0-2dd4bf)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-30%20passed-2dd4bf)](test/tranche.test.mjs)
[![Live demo](https://img.shields.io/badge/live%20demo-GitHub%20Pages-2dd4bf)](https://silizabusiness.github.io/tranche/)
[![BSC testnet anchor](https://img.shields.io/badge/BSC%20testnet-anchor%20confirmed-2dd4bf)](https://testnet.bscscan.com/tx/0x1a9832f79a470f48896e9362470541e9607e3ab5a0db55340f438492b85640e2)
[![Release](https://img.shields.io/badge/release-v1.0.0-2dd4bf)](https://github.com/silizabusiness/tranche/releases/tag/v1.0.0)

Tranche lets a basket manager publish one commitment to a basket of Four.meme and Stock Meme tokens on BNB Chain, prove that the basket obeys its policy without opening any position, and later open exactly one position for an auditor or an investor. The other tokens and weights stay sealed.

- **Live app:** https://silizabusiness.github.io/tranche/
- **Demo video:** https://github.com/silizabusiness/tranche/releases/download/v1.0.0/tranche-demo.mp4
- **Pitch deck:** https://github.com/silizabusiness/tranche/releases/download/v1.0.0/tranche-pitch-deck.pdf
- **Anchor on BSC testnet (block 151,113,100):** https://testnet.bscscan.com/tx/0x1a9832f79a470f48896e9362470541e9607e3ab5a0db55340f438492b85640e2

![Tranche banner](profile-assets/banner.png)

## The problem

A manager who runs a basket of Four.meme launches and Stock Meme tokens has two bad options. Publishing the composition exposes the strategy, invites copy-trading and front-running, and shows every holder how concentrated the basket is. Keeping it private asks investors and auditors to trust the manager's word that the weights add up to 100%, that no single meme dominates, and that no excluded token is inside.

Tranche separates the two: the rules become publicly verifiable, while the composition stays private until the manager chooses to open one tranche.

## What Tranche does

1. **Basket model.** Each position has a symbol, token contract, category (`four-meme` or `stock-meme`), weight in basis points and a manager-declared reference price.
2. **Salted commitments.** Every position is committed as a keccak256 leaf that includes a fresh 32-byte salt and Pedersen commitments to its weight, token and category. The salt stops anyone from brute-forcing the small weight space (0 to 10,000 bps) from a published leaf.
3. **Merkle root.** Leaves form a sorted-pair keccak256 Merkle tree. The root commits to the whole basket and to the position count.
4. **Zero-knowledge policy proof.** Without opening any position, the manager proves:
   - the weights sum to exactly **10,000 bps**;
   - no position is above the **concentration cap** (demo: 35%);
   - no position holds a token on the **exclusion list**;
   - **Stock Meme** and **Four.meme** exposure meet the configured minimums (demo: at least 20% and 50%).
5. **Selective-disclosure receipts.** A receipt opens one position: symbol, token, category, weight, reference price, salt, commitment openings and the Merkle path to the root, plus the policy proof. The other positions are not in the file.
6. **Anchor.** The root and the policy hash are written to BSC testnet in the calldata of one self-transaction with the prefix `TRANCHE1:`.
7. **Auditor desk.** Nineteen checks recompute the receipt and read the anchor transaction live from BSC testnet: chain ID, transaction success, exact calldata, and issuer.

## What Makes Tranche Different

- **Baskets, not another sealed launch.** Most Four.meme privacy entries focus on sealed-bid launches or holder proofs. Tranche covers a different line of the track: portfolios of Four.meme and Stock Meme tokens with selective disclosure.
- **Policy proofs that hide every position.** The policy proof is zero-knowledge. It publishes Pedersen commitments for each sealed slot and sigma proofs (bit range proofs, a sum proof, category-link proofs and non-membership proofs) bound to the Merkle root. A verifier learns that the rules hold, the number of positions, and nothing about which tokens or weights are inside.
- **One tranche at a time.** A receipt binds the opened position to its sealed slot in the policy proof, so an opened position cannot be swapped for another slot.
- **Real Four.meme and OpenFour reads.** The demo basket uses six live tokens read from Four.meme `TokenManager2` on BSC mainnet (`0x5c952063c7fc8610FFDB798152D69F0B9550762b`). Two of them are Stock Meme tokens quoted in RWA stock assets (DJTB and SPCXB). The OpenFour Registry is read on mainnet and testnet and resolves the documented Core addresses.
- **Real anchor.** The demo root is anchored on BSC testnet and the auditor desk checks that transaction live.
- **Tamper detection.** Changing a disclosed weight breaks the Pedersen opening, the leaf, the Merkle path and the slot binding at once.

## Privacy model and limits

| What stays private | Who sees what | How it is verified |
|---|---|---|
| Token, category, weight and reference price of every unopened position | Public observers see the Merkle root, the policy hash, the policy and the number of positions | Salted keccak256 leaves, Merkle root anchored on BSC testnet |
| All positions when only the policy is checked | Anyone with the policy proof sees commitments, not openings | Zero-knowledge policy proof |
| The other positions when one receipt is issued | The receipt holder sees one position and the Merkle path | Leaf recomputation, Merkle path, slot binding |

Known limits, stated plainly:

- The policy proof reveals the **number of positions**. The Merkle path length also reveals it.
- Pedersen commitments are perfectly hiding and computationally binding. The keccak256 leaves are binding; their hiding depends on the 32-byte salt.
- The anchor is a calldata record, not a contract. It timestamps the root and the policy hash; it does not enforce the policy on-chain.
- Reference prices are manager-declared snapshots. They are committed, but not checked against an oracle, and Tranche does not prove returns.
- The exclusion list is chosen by the manager or agreed with the auditor. It is not an official Four.meme blocklist.
- Tranche does not custody, buy or sell tokens. Category labels are declared by the manager and committed; the app helps by reading each token's quote asset from `TokenManager2`.
- The demo basket is a public sample, so its openings ship with the app. A real basket keeps its salts with the manager.

## Live BNB Chain evidence

| Item | Value |
|---|---|
| Network | BSC testnet, chain ID 97 |
| Anchor transaction | [`0x1a9832f79a470f48896e9362470541e9607e3ab5a0db55340f438492b85640e2`](https://testnet.bscscan.com/tx/0x1a9832f79a470f48896e9362470541e9607e3ab5a0db55340f438492b85640e2) |
| Block | 151,113,100 (2026-12-28 13:51 CET) |
| Status | success, 26,480 gas at 0.1 gwei |
| Issuer (from = to) | `0x5B99Ad394FDCFbbB69692c8743fD3f16aa46A94D` |
| Merkle root | `0x096424e7ca769bd74cc135fcbcf6dd36d3950640b1051ede147e00efec4e0567` |
| Policy hash | `0x5f4da7253d206d94e850a9569c3b8e829e0a3f8577adf7f47f79161c66c8d947` |
| Calldata | `TRANCHE1:` + root + policy hash (137 bytes) |

Official contracts read live by the app:

| Contract | Network | Address | Source |
|---|---|---|---|
| Four.meme TokenManager2 | BSC mainnet | `0x5c952063c7fc8610FFDB798152D69F0B9550762b` | four-meme-community/fourmeme-docs |
| Four.meme TokenManagerHelper3 | BSC mainnet | `0xF251F83e40a78868FcfA3FA4599Dad6494E46034` | four-meme-community/fourmeme-docs |
| OpenFour Registry | BSC mainnet | `0x912CEf0C3aE9Ab6eB3Ec87cab69371cFb317Ab94` | four-meme-community/openfour-docs |
| OpenFour Core | BSC mainnet | `0xebe7b6C1089D9F72aD07f34E36d898e44E5e27f3` | four-meme-community/openfour-docs |
| OpenFour Registry | BSC testnet | `0xE5014c0616e528B0ABF7CC120A58032c1FbE7060` | openfour-docs `developer/fork-deploy/source/bsctestnet.json` |
| OpenFour Core | BSC testnet | `0xd6DAC7815A3B007822E0829bcDB3f193041285Db` | openfour-docs `developer/fork-deploy/source/bsctestnet.json` |

## App

Four views, all functional:

- **Basket Builder:** edit positions, import and download CSV, load the anchored demo basket, set the cap, category minimums and exclusion list, seal the basket, and produce the Merkle root and anchor payload.
- **Selective Proofs:** open one tranche while the others stay sealed, inspect the receipt, copy or download it, download the policy proof, and jump to verification.
- **Auditor Verify:** paste or upload a receipt, run the checks, tamper with the disclosed weight, and restore the original.
- **OpenFour Network:** live block heights, official contract reads, the anchor transaction and the demo tokens read from `TokenManager2`.

## Run locally

```bash
npm ci
npm test          # 30 tests, including live BSC reads
npm run build     # builds web/ into docs/
python3 -m http.server 8080 --directory docs
```

Anchor a new basket on BSC testnet (the signing key is read from a local file and never written to the repository):

```bash
node scripts/anchor.mjs evidence/demo-basket.json --dry   # gas and balance check
```

## Repository layout

```
src/engine.js          commitments, Merkle tree, policy proof, receipts, anchor codec
test/tranche.test.mjs  test suite
web/                   app source (Vite)
docs/                  GitHub Pages build, demo data, pitch deck
evidence/              demo basket, policy proof, receipts, anchor record
scripts/               demo builder, receipt builder, anchor script
profile-assets/        logo, banner, screenshots, demo video
```

Cryptographic details: [docs/PROTOCOL.md](docs/PROTOCOL.md).

## License

Apache-2.0. Built by Pau Pérez.

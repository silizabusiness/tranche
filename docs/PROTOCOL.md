# Tranche protocol

All hashes are keccak256. All curve operations use secp256k1. Scalars are reduced modulo the group order `n`.

## 1. Positions

A position is `(index, symbol, token, category, weightBps, referencePrice)`.

- `category` is `four-meme` (0) or `stock-meme` (1).
- `weightBps` is an integer from 0 to 10,000.
- A basket has 2 to 16 positions.

## 2. Pedersen commitments

`H` is a secp256k1 generator with unknown discrete log, derived by try-and-increment from `TRANCHE1:PEDERSEN:H:v1`.

For each position the manager samples 32-byte `salt` and blindings `rw`, `rt`, `rc`:

```
Cw = weightBps * G + rw * H
Ct = token     * G + rt * H      (token address as a scalar)
Cc = category  * G + rc * H
```

## 3. Leaf and Merkle root

```
leaf = keccak256( keccak256("TRANCHE1:LEAF:v1") || uint16(index) || token(20) || keccak256(symbol)
                 || uint8(category) || uint16(weightBps) || utf8(referencePrice) || 0x00
                 || salt(32) || Cw(33) || Ct(33) || Cc(33) )
node = keccak256( keccak256("TRANCHE1:NODE:v1") || min(a, b) || max(a, b) )
root = keccak256( keccak256("TRANCHE1:ROOT:v1") || uint16(positionCount) || top )
```

An unpaired node is promoted unchanged. Sorted pairs make the path direction implicit.

## 4. Policy

```
policy = { version: 1, maxWeightBps, minStockMemeBps, minFourMemeBps, flaggedTokens: sorted unique lowercase }
policyHash = keccak256(canonical JSON with sorted keys)
```

## 5. Zero-knowledge policy proof

The proof publishes, for every slot, `leaf`, `Cw`, `Ct`, `Cc` and the Merkle path. Every slot must hash into the root, which binds the Pedersen commitments to the basket.

Fiat–Shamir challenges are keccak256 over a transcript that includes the root, the policy hash, the position count, the slots and the canonical policy.

| Rule | Proof |
|---|---|
| Sum of weights = 10,000 | `sum(Cw) - 10000*G` is a multiple of `H`; Schnorr proof of knowledge of that discrete log |
| Each weight ≤ cap | 14-bit range proof on `Cw` and on `cap*G - Cw`, each bit proven 0 or 1 with an OR proof |
| Category is a bit | OR proof that `Cc` commits to 0 or 1 |
| Stock exposure | `S_i` commits to `category_i * weight_i`, shown with a 4-way OR proof over (category bit, S_i = 0 or S_i = weight_i) |
| Stock minimum | range proof that `sum(S_i) - minStock*G` is in range |
| Four.meme minimum | range proof that `(10000 - minFour)*G - sum(S_i)` is in range |
| Exclusion | for each slot and each excluded token `f`, `Ct - f*G` commits to a non-zero value, shown by publishing an inverse commitment and proving the product of the openings is 1 |

Range bounds are safe because every committed value is proven to lie in `[0, 2^14)`, so no sum wraps modulo `n`.

The proof reveals the number of positions and the commitments. It does not reveal symbols, tokens, categories, weights, salts or blindings.

## 6. Selective-disclosure receipt

```
{
  type: "tranche-selective-receipt", version: 1,
  basketId, basketName, root, policyHash, positionCount,
  disclosed: { index, symbol, token, category, weightBps, referencePrice, salt, rw, rt, rc, cw, ct, cc, leaf },
  merklePath,
  policyProof,
  anchor: { chainId, txHash, blockNumber, from, to, calldata, explorer }
}
```

Verification:

1. JSON and format.
2. `Cw`, `Ct`, `Cc` open to the disclosed weight, token and category.
3. The leaf recomputes from the disclosed fields and the salt.
4. The Merkle path reaches the root.
5. The disclosed commitments equal slot `index` of the policy proof.
6. The policy proof verifies.
7. The disclosed position respects the cap and the exclusion list.
8. The anchor calldata encodes this root and policy hash.
9. Live on BSC testnet: chain ID 97, transaction success, calldata equal to the on-chain input, sender equal to the issuer.

## 7. Anchor

```
payload  = "TRANCHE1:" || hex(root) || hex(policyHash)
calldata = utf8(payload)        // 137 bytes
```

The transaction is sent from the issuer wallet to itself with zero value on BSC testnet.

import { writeFileSync, readFileSync } from 'node:fs';
import * as E from '../src/engine.js';
const demo = JSON.parse(readFileSync('evidence/demo-basket.json', 'utf8'));
const anchor = JSON.parse(readFileSync('evidence/anchor.json', 'utf8'));
if (anchor.merkleRoot !== demo.root) throw new Error('anchor root mismatch');
const secrets = JSON.parse(readFileSync('evidence/demo-secrets.json', 'utf8'));
const basket = E.sealBasket({ basketId: demo.basketId, name: demo.name, positions: demo.positions, policy: demo.policy, secrets });
if (basket.root !== demo.root) throw new Error('root drift');
const pp = JSON.parse(readFileSync('evidence/demo-policy-proof.json', 'utf8'));
const anchorRef = { network: 'BSC Testnet', chainId: 97, txHash: anchor.txHash, blockNumber: anchor.blockNumber, from: anchor.from, to: anchor.to, calldata: anchor.calldata, explorer: anchor.explorer };
const receipts = basket.positions.map((_, i) => E.issueReceipt(basket, i, pp, anchorRef));
for (const r of receipts) { const v = E.verifyReceipt(r); if (!v.ok) throw new Error('receipt failed ' + JSON.stringify(v.checks.filter(c => !c.ok))); }
const pub = { demo: { ...demo, anchor: anchorRef }, policyProof: pp, receipts };
writeFileSync('docs/demo-basket.json', JSON.stringify(pub));
writeFileSync('evidence/demo-receipts.json', JSON.stringify(receipts, null, 2));
console.log('receipts', receipts.length, 'verified');

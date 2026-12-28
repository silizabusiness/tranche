import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine.js';

const demo = JSON.parse(readFileSync(new URL('../evidence/demo-basket.json', import.meta.url)));
const anchor = JSON.parse(readFileSync(new URL('../evidence/anchor.json', import.meta.url)));
const secrets = JSON.parse(readFileSync(new URL('../evidence/demo-secrets.json', import.meta.url)));
const storedProof = JSON.parse(readFileSync(new URL('../evidence/demo-policy-proof.json', import.meta.url)));

let basket, proof, receipt;
beforeAll(() => {
  basket = E.sealBasket({ basketId: demo.basketId, name: demo.name, positions: demo.positions, policy: demo.policy, secrets });
  proof = storedProof;
  receipt = E.issueReceipt(basket, 0, proof, { chainId: 97, txHash: anchor.txHash, calldata: anchor.calldata, from: anchor.from });
});
const clone = (x) => JSON.parse(JSON.stringify(x));
const failed = (res) => res.checks.filter((c) => !c.ok).map((c) => c.id);
const rpc = async (url, method, params) => {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  return (await res.json()).result;
};
const selector = (sig) => '0x' + Buffer.from(E.keccak(sig)).toString('hex').slice(0, 8);

describe('basket model and policy', () => {
  it('normalizes positions and rejects bad categories, weights and addresses', () => {
    expect(() => E.normalizePosition({ symbol: 'X', token: '0x123', category: 'four-meme', weightBps: 1 }, 0)).toThrow();
    expect(() => E.normalizePosition({ symbol: 'X', token: demo.positions[0].token, category: 'other', weightBps: 1 }, 0)).toThrow();
    expect(() => E.normalizePosition({ symbol: 'X', token: demo.positions[0].token, category: 'four-meme', weightBps: 10001 }, 0)).toThrow();
    expect(() => E.normalizePosition({ symbol: 'X', token: demo.positions[0].token, category: 'four-meme', weightBps: 10.5 }, 0)).toThrow();
  });
  it('demo basket satisfies its policy: 10000 bps, cap, exclusion, category minimums', () => {
    const ev = E.evaluatePolicy(demo.positions, demo.policy);
    expect(ev.ok).toBe(true);
    expect(ev.sumBps).toBe(10000);
    expect(ev.stockMemeBps).toBe(3000);
    expect(ev.fourMemeBps).toBe(7000);
  });
  it('detects each policy violation', () => {
    const base = clone(demo.positions);
    const bad = clone(base); bad[0].weightBps = 2400;
    expect(E.evaluatePolicy(bad, demo.policy).checks.weightSum).toBe(false);
    const conc = clone(base); conc[0].weightBps = 3600; conc[1].weightBps = 650;
    expect(E.evaluatePolicy(conc, demo.policy).checks.concentration).toBe(false);
    const flag = clone(base); flag[2].token = demo.policy.flaggedTokens[0];
    expect(E.evaluatePolicy(flag, demo.policy).checks.exclusion).toBe(false);
    expect(E.evaluatePolicy(base, { ...demo.policy, minStockMemeBps: 3500 }).checks.stockMemeMinimum).toBe(false);
    expect(E.evaluatePolicy(base, { ...demo.policy, minFourMemeBps: 7500 }).checks.fourMemeMinimum).toBe(false);
  });
  it('policy hash is canonical: flagged order and case do not matter', () => {
    const a = E.policyHash({ maxWeightBps: 3500, flaggedTokens: ['0xEA1207f822e7F316a8a516740bCD06f8BD71FFfF', '0x' + '11'.repeat(20)] });
    const b = E.policyHash({ maxWeightBps: 3500, flaggedTokens: ['0x' + '11'.repeat(20), '0xea1207f822e7f316a8a516740bcd06f8bd71ffff', '0x' + '11'.repeat(20)] });
    expect(a).toBe(b);
    expect(E.policyHash({ ...demo.policy, maxWeightBps: 3400 })).not.toBe(E.policyHash(demo.policy));
  });
});

describe('salted commitments and Merkle root', () => {
  it('resealing with stored secrets reproduces the anchored root', () => {
    expect(basket.root).toBe(demo.root);
    expect(basket.root).toBe(anchor.merkleRoot);
    expect(basket.policyHash).toBe(anchor.policyHash);
  });
  it('fresh salts change every leaf and the root (hiding against brute force)', () => {
    const again = E.sealBasket({ basketId: demo.basketId, name: demo.name, positions: demo.positions, policy: demo.policy });
    expect(again.root).not.toBe(basket.root);
    for (let i = 0; i < again.leaves.length; i++) expect(again.leaves[i]).not.toBe(basket.leaves[i]);
    expect(again.positions[0].salt).toMatch(/^0x[0-9a-f]{64}$/);
  });
  it('leaf changes when weight, token, category, symbol, price or salt changes', () => {
    const p = basket.positions[0];
    const s = { salt: p.salt, cw: p.cw, ct: p.ct, cc: p.cc };
    const base = E.leafHash(p, s);
    expect(E.leafHash({ ...p, weightBps: p.weightBps + 1 }, s)).not.toBe(base);
    expect(E.leafHash({ ...p, token: basket.positions[1].token }, s)).not.toBe(base);
    expect(E.leafHash({ ...p, category: 'stock-meme' }, s)).not.toBe(base);
    expect(E.leafHash({ ...p, symbol: 'OTHER' }, s)).not.toBe(base);
    expect(E.leafHash({ ...p, referencePrice: '1' }, s)).not.toBe(base);
    expect(E.leafHash(p, { ...s, salt: '0x' + '00'.repeat(32) })).not.toBe(base);
  });
  it('Merkle paths verify for every position and fail for a wrong leaf or wrong count', () => {
    for (let i = 0; i < basket.leaves.length; i++) {
      const path = E.merklePath(basket.tree, i);
      expect(E.verifyMerklePath(basket.leaves[i], path, basket.root, 6)).toBe(true);
      expect(E.verifyMerklePath(basket.leaves[(i + 1) % 6], path, basket.root, 6)).toBe(false);
      expect(E.verifyMerklePath(basket.leaves[i], path, basket.root, 5)).toBe(false);
    }
  });
  it('supports odd basket sizes (3, 5) with promoted nodes', () => {
    for (const n of [3, 5]) {
      const ps = demo.positions.slice(0, n).map((p) => ({ ...p }));
      const b = E.sealBasket({ positions: ps, policy: { maxWeightBps: 10000 } });
      for (let i = 0; i < n; i++) expect(E.verifyMerklePath(b.leaves[i], E.merklePath(b.tree, i), b.root, n)).toBe(true);
    }
  });
});

describe('zero-knowledge policy proof', () => {
  it('stored demo policy proof verifies', () => {
    const res = E.verifyPolicyProof(proof);
    expect(res.every((c) => c.ok)).toBe(true);
    expect(res.map((c) => c.id)).toEqual(['policy-hash', 'policy-slots', 'policy-sum', 'policy-cap', 'policy-stock', 'policy-four', 'policy-exclusion']);
  });
  it('a freshly generated proof verifies and carries no symbol, token or salt in clear', () => {
    const pp = E.provePolicy(basket);
    expect(E.verifyPolicyProof(pp).every((c) => c.ok)).toBe(true);
    const text = JSON.stringify(pp).toLowerCase();
    for (const p of basket.positions) {
      expect(text.includes(p.token.slice(2).toLowerCase())).toBe(false);
      expect(text.includes(p.salt.slice(2))).toBe(false);
    }
    expect(text.includes('fourcard')).toBe(false);
  });
  it('refuses to prove a basket that breaks the policy', () => {
    const ps = clone(demo.positions); ps[0].weightBps = 4000; ps[1].weightBps = 250;
    const b = E.sealBasket({ positions: ps, policy: demo.policy });
    expect(() => E.provePolicy(b)).toThrow(/violates policy/);
    const fl = clone(demo.positions); fl[3].token = demo.policy.flaggedTokens[0];
    expect(() => E.provePolicy(E.sealBasket({ positions: fl, policy: demo.policy }))).toThrow(/exclusion/);
  });
  it('rejects a proof whose stated cap is tightened after the fact', () => {
    const pp = clone(proof);
    pp.policy.maxWeightBps = 2000;
    pp.policyHash = E.policyHash(pp.policy);
    expect(E.verifyPolicyProof(pp).find((c) => c.id === 'policy-cap').ok).toBe(false);
  });
  it('rejects a proof if a sealed slot commitment is swapped', () => {
    const pp = clone(proof);
    pp.slots[1].cw = pp.slots[2].cw;
    expect(E.verifyPolicyProof(pp).some((c) => !c.ok)).toBe(true);
  });
  it('rejects a proof bound to another root', () => {
    const pp = clone(proof);
    pp.root = '0x' + 'ab'.repeat(32);
    expect(E.verifyPolicyProof(pp).find((c) => c.id === 'policy-slots').ok).toBe(false);
  });
  it('rejects a tampered sum proof', () => {
    const pp = clone(proof);
    pp.sumProof.z = '0x' + '01'.repeat(32);
    expect(E.verifyPolicyProof(pp).find((c) => c.id === 'policy-sum').ok).toBe(false);
  });
  it('rejects a tampered exclusion proof', () => {
    const pp = clone(proof);
    pp.exclusion[0][0].proof.zm = '0x' + '02'.repeat(32);
    expect(E.verifyPolicyProof(pp).find((c) => c.id === 'policy-exclusion').ok).toBe(false);
  });
  it('rejects a tampered category link proof', () => {
    const pp = clone(proof);
    pp.stockLinks[4].zx[3] = '0x' + '03'.repeat(32);
    expect(E.verifyPolicyProof(pp).find((c) => c.id === 'policy-stock').ok).toBe(false);
  });
});

describe('selective disclosure receipts', () => {
  it('every demo position receipt verifies', () => {
    for (let i = 0; i < 6; i++) {
      const r = E.issueReceipt(basket, i, proof, { chainId: 97, txHash: anchor.txHash, calldata: anchor.calldata });
      const res = E.verifyReceipt(r);
      expect(res.ok, failed(res).join(',')).toBe(true);
    }
  });
  it('a receipt discloses one position only', () => {
    const text = JSON.stringify({ ...receipt, policyProof: undefined }).toLowerCase();
    for (let i = 1; i < 6; i++) {
      expect(text.includes(basket.positions[i].token.slice(2).toLowerCase())).toBe(false);
      expect(text.includes(basket.positions[i].salt.slice(2))).toBe(false);
    }
    expect(receipt.disclosed.weightBps).toBe(2450);
  });
  it('tampering the disclosed weight fails', () => {
    const r = clone(receipt); r.disclosed.weightBps = 2500;
    const res = E.verifyReceipt(r);
    expect(res.ok).toBe(false);
    expect(failed(res)).toContain('pedersen');
    expect(failed(res)).toContain('leaf');
  });
  it('tampering token, category, salt or symbol fails', () => {
    for (const mut of [(r) => { r.disclosed.token = basket.positions[1].token; }, (r) => { r.disclosed.category = 'stock-meme'; }, (r) => { r.disclosed.salt = '0x' + '12'.repeat(32); }, (r) => { r.disclosed.symbol = 'FAKE'; }]) {
      const r = clone(receipt); mut(r);
      expect(E.verifyReceipt(r).ok).toBe(false);
    }
  });
  it('tampering the Merkle path or root fails', () => {
    const r = clone(receipt); r.merklePath[0] = '0x' + '34'.repeat(32);
    expect(failed(E.verifyReceipt(r))).toContain('merkle');
    const r2 = clone(receipt); r2.root = '0x' + '56'.repeat(32);
    expect(E.verifyReceipt(r2).ok).toBe(false);
  });
  it('rejects malformed receipts', () => {
    expect(E.verifyReceipt({}).ok).toBe(false);
    expect(E.verifyReceipt(null).ok).toBe(false);
    const r = clone(receipt); r.disclosed.rw = '0xzz';
    expect(E.verifyReceipt(r).ok).toBe(false);
  });
});

describe('BSC testnet anchor', () => {
  it('payload is TRANCHE1: + root + policy hash and round-trips through calldata', () => {
    const payload = E.anchorPayload(basket);
    expect(payload).toBe('TRANCHE1:' + basket.root.slice(2) + basket.policyHash.slice(2));
    const data = E.encodeAnchorCalldata(payload);
    expect(data).toBe(anchor.calldata);
    const dec = E.decodeAnchorCalldata(data);
    expect(dec.merkleRoot).toBe(basket.root);
    expect(dec.policyHash).toBe(basket.policyHash);
    expect(E.decodeAnchorCalldata('0x1234')).toBe(null);
  });
  it('recorded anchor is a successful self-transaction from the isolated wallet', () => {
    expect(anchor.status).toBe('success');
    expect(anchor.chainId).toBe(97);
    expect(anchor.from.toLowerCase()).toBe('0x5b99ad394fdcfbbb69692c8743fd3f16aa46a94d');
    expect(anchor.to.toLowerCase()).toBe(anchor.from.toLowerCase());
    expect(anchor.txHash).toMatch(/^0x[0-9a-f]{64}$/);
  });
  it('receipt anchor check fails if calldata carries another root', () => {
    const r = clone(receipt);
    r.anchor.calldata = E.encodeAnchorCalldata('TRANCHE1:' + '00'.repeat(32) + basket.policyHash.slice(2));
    expect(failed(E.verifyReceipt(r))).toContain('anchor-payload');
    expect(E.verifyReceipt(receipt).checks.find((c) => c.id === 'anchor-payload').ok).toBe(true);
  });
  it('live: BSC testnet RPC returns the anchor transaction with the exact calldata', async () => {
    const tx = await rpc(E.BSC_TESTNET_RPC, 'eth_getTransactionByHash', [anchor.txHash]);
    expect(tx).toBeTruthy();
    expect(tx.input.toLowerCase()).toBe(anchor.calldata.toLowerCase());
    expect(tx.from.toLowerCase()).toBe(anchor.from.toLowerCase());
    expect(Number(BigInt(tx.blockNumber))).toBe(anchor.blockNumber);
    const rc = await rpc(E.BSC_TESTNET_RPC, 'eth_getTransactionReceipt', [anchor.txHash]);
    expect(rc.status).toBe('0x1');
  }, 30000);
});

describe('Four.meme / OpenFour live reads', () => {
  it('live: TokenManager2 on BSC mainnet has code and OpenFour registries resolve the documented cores', async () => {
    const code = await rpc(E.BSC_MAINNET_RPC, 'eth_getCode', ['0x5c952063c7fc8610FFDB798152D69F0B9550762b', 'latest']);
    expect(code.length).toBeGreaterThan(2);
    const sel = selector('openFourCore()');
    const core = await rpc(E.BSC_MAINNET_RPC, 'eth_call', [{ to: '0x912CEf0C3aE9Ab6eB3Ec87cab69371cFb317Ab94', data: sel }, 'latest']);
    expect('0x' + core.slice(-40)).toBe('0xebe7b6c1089d9f72ad07f34e36d898e44e5e27f3');
    const coreT = await rpc(E.BSC_TESTNET_RPC, 'eth_call', [{ to: '0xE5014c0616e528B0ABF7CC120A58032c1FbE7060', data: sel }, 'latest']);
    expect('0x' + coreT.slice(-40)).toBe('0xd6dac7815a3b007822e0829bcdb3f193041285db');
  }, 30000);
  it('live: every demo basket token is managed by Four.meme TokenManager2', async () => {
    const sel = selector('_tokenInfos(address)');
    for (const p of demo.positions) {
      const out = await rpc(E.BSC_MAINNET_RPC, 'eth_call', [{ to: '0x5c952063c7fc8610FFDB798152D69F0B9550762b', data: sel + p.token.slice(2).toLowerCase().padStart(64, '0') }, 'latest']);
      expect('0x' + out.slice(2 + 24, 2 + 64)).toBe(p.token.toLowerCase());
    }
  }, 30000);
});

// Tranche cryptographic engine.
// Salted keccak256 Merkle commitments for Four.meme / Stock Meme baskets,
// plus a zero-knowledge policy proof (Pedersen commitments + sigma protocols on secp256k1)
// that shows the basket obeys its policy without opening any position.
// The same module runs in Node (tests, anchoring) and in the browser (Vite bundle).

import { keccak_256 } from '@noble/hashes/sha3.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { bytesToHex, hexToBytes, concatBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';

const Pt = secp256k1.Point;
export const N = Pt.Fn.ORDER;
const G = Pt.BASE;

export const VERSION = 1;
export const TOTAL_BPS = 10000;
export const RANGE_BITS = 14; // 2^14 = 16384 > 10000
export const CATEGORIES = ['four-meme', 'stock-meme'];
export const ANCHOR_PREFIX = 'TRANCHE1:';

export const BSC_MAINNET_RPC = 'https://bsc-dataseed.bnbchain.org';
export const BSC_TESTNET_RPC = 'https://bsc-testnet-rpc.publicnode.com';

// ---------------------------------------------------------------- bytes
export const toHex = (b) => '0x' + bytesToHex(b);
export function fromHex(h) {
  if (typeof h !== 'string') throw new Error('hex string expected');
  const s = h.startsWith('0x') ? h.slice(2) : h;
  if (s.length % 2 || /[^0-9a-fA-F]/.test(s)) throw new Error('invalid hex');
  return hexToBytes(s);
}
export const keccak = (...parts) => keccak_256(concatBytes(...parts.map((p) => (typeof p === 'string' ? utf8ToBytes(p) : p))));
const u8 = (n, len) => { const b = new Uint8Array(len); let v = BigInt(n); for (let i = len - 1; i >= 0; i--) { b[i] = Number(v & 0xffn); v >>= 8n; } return b; };
const mod = (x) => ((x % N) + N) % N;
const utf8 = (s) => utf8ToBytes(s);

export function randomScalar() {
  for (;;) { const x = mod(BigInt(toHex(randomBytes(48)))); if (x !== 0n) return x; }
}
export const randomSalt = () => toHex(randomBytes(32));

// ---------------------------------------------------------------- curve helpers
const pc = (P) => toHex(P.toBytes(true));
function pd(h) {
  const P = Pt.fromBytes(fromHex(h));
  P.assertValidity();
  return P;
}
function mul(P, k) { k = mod(k); return k === 0n ? Pt.ZERO : P.multiply(k); }
const add = (A, B) => A.add(B);
const sub = (A, B) => A.subtract(B);
const eq = (A, B) => A.equals(B);

// Pedersen generator H with unknown discrete log: try-and-increment from a public domain string.
function deriveH() {
  for (let i = 0; i < 256; i++) {
    const x = keccak('TRANCHE1:PEDERSEN:H:v1', u8(i, 1));
    try { const P = Pt.fromBytes(concatBytes(new Uint8Array([0x02]), x)); P.assertValidity(); if (!P.is0()) return P; } catch { /* next */ }
  }
  throw new Error('H derivation failed');
}
export const H = deriveH();
export const G_HEX = pc(G);
export const H_HEX = pc(H);

export const commit = (v, r) => add(mul(G, BigInt(v)), mul(H, r));

// ---------------------------------------------------------------- addresses / validation
export function normAddr(a) {
  if (typeof a !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(a)) throw new Error('invalid address: ' + a);
  return a.toLowerCase();
}
const addrBytes = (a) => fromHex(normAddr(a));
const addrScalar = (a) => BigInt(normAddr(a));

export function normalizePolicy(p) {
  const max = Number(p.maxWeightBps);
  const minStock = Number(p.minStockMemeBps ?? 0);
  const minFour = Number(p.minFourMemeBps ?? 0);
  for (const [k, v] of [['maxWeightBps', max], ['minStockMemeBps', minStock], ['minFourMemeBps', minFour]]) {
    if (!Number.isInteger(v) || v < 0 || v > TOTAL_BPS) throw new Error(k + ' must be an integer between 0 and 10000');
  }
  if (max === 0) throw new Error('maxWeightBps must be positive');
  const flagged = [...new Set((p.flaggedTokens || []).map(normAddr))].sort();
  return { version: VERSION, maxWeightBps: max, minStockMemeBps: minStock, minFourMemeBps: minFour, flaggedTokens: flagged };
}
export function canonicalPolicy(p) {
  const n = normalizePolicy(p);
  return JSON.stringify({ flaggedTokens: n.flaggedTokens, maxWeightBps: n.maxWeightBps, minFourMemeBps: n.minFourMemeBps, minStockMemeBps: n.minStockMemeBps, version: n.version });
}
export const policyHash = (p) => toHex(keccak(canonicalPolicy(p)));

export function normalizePosition(p, index) {
  const weightBps = Number(p.weightBps);
  if (!Number.isInteger(weightBps) || weightBps < 0 || weightBps > TOTAL_BPS) throw new Error('weightBps must be an integer 0..10000 at position ' + index);
  if (!CATEGORIES.includes(p.category)) throw new Error('category must be four-meme or stock-meme at position ' + index);
  const symbol = String(p.symbol ?? '').trim();
  if (!symbol || symbol.length > 40) throw new Error('symbol required (max 40 chars) at position ' + index);
  const referencePrice = String(p.referencePrice ?? '0').trim();
  if (!/^\d+(\.\d+)?$/.test(referencePrice)) throw new Error('referencePrice must be a decimal string at position ' + index);
  return { index, symbol, token: normAddr(p.token), category: p.category, weightBps, referencePrice };
}

// Plain evaluation of the policy on the full basket (manager side).
export function evaluatePolicy(positions, policy) {
  const pol = normalizePolicy(policy);
  const ps = positions.map((p, i) => normalizePosition(p, i));
  const sum = ps.reduce((a, p) => a + p.weightBps, 0);
  const stock = ps.filter((p) => p.category === 'stock-meme').reduce((a, p) => a + p.weightBps, 0);
  const four = sum - stock;
  const flaggedSet = new Set(pol.flaggedTokens);
  const over = ps.filter((p) => p.weightBps > pol.maxWeightBps).map((p) => p.index);
  const flaggedHits = ps.filter((p) => flaggedSet.has(p.token)).map((p) => p.index);
  const dup = new Set(ps.map((p) => p.token)).size !== ps.length;
  const checks = {
    weightSum: sum === TOTAL_BPS,
    concentration: over.length === 0,
    exclusion: flaggedHits.length === 0,
    stockMemeMinimum: stock >= pol.minStockMemeBps,
    fourMemeMinimum: four >= pol.minFourMemeBps,
    distinctTokens: !dup,
    positionCount: ps.length >= 2 && ps.length <= 16,
  };
  return { ok: Object.values(checks).every(Boolean), checks, sumBps: sum, stockMemeBps: stock, fourMemeBps: four, overCap: over, flaggedHits };
}

// ---------------------------------------------------------------- leaves & Merkle
const LEAF_DOMAIN = keccak('TRANCHE1:LEAF:v1');
const NODE_DOMAIN = keccak('TRANCHE1:NODE:v1');
const ROOT_DOMAIN = keccak('TRANCHE1:ROOT:v1');

export function leafHash(pos, secrets) {
  const p = normalizePosition(pos, pos.index);
  return toHex(keccak(
    LEAF_DOMAIN, u8(p.index, 2), addrBytes(p.token), keccak(utf8(p.symbol)), u8(CATEGORIES.indexOf(p.category), 1),
    u8(p.weightBps, 2), utf8(p.referencePrice), new Uint8Array([0]), fromHex(secrets.salt),
    fromHex(secrets.cw), fromHex(secrets.ct), fromHex(secrets.cc),
  ));
}
const nodeHash = (a, b) => { const [x, y] = a.toLowerCase() <= b.toLowerCase() ? [a, b] : [b, a]; return toHex(keccak(NODE_DOMAIN, fromHex(x), fromHex(y))); };

export function buildMerkle(leaves) {
  if (!leaves.length) throw new Error('empty basket');
  const layers = [leaves.map((l) => l.toLowerCase())];
  while (layers[layers.length - 1].length > 1) {
    const cur = layers[layers.length - 1];
    const next = [];
    for (let i = 0; i < cur.length; i += 2) next.push(i + 1 < cur.length ? nodeHash(cur[i], cur[i + 1]) : cur[i]);
    layers.push(next);
  }
  const top = layers[layers.length - 1][0];
  const root = toHex(keccak(ROOT_DOMAIN, u8(leaves.length, 2), fromHex(top)));
  return { root, layers };
}
export function merklePath(tree, index) {
  const path = [];
  let idx = index;
  for (let l = 0; l < tree.layers.length - 1; l++) {
    const layer = tree.layers[l];
    const sib = idx ^ 1;
    if (sib < layer.length) path.push(layer[sib]);
    idx >>= 1;
  }
  return path;
}
export function verifyMerklePath(leaf, path, root, leafCount) {
  let cur = leaf.toLowerCase();
  for (const s of path) cur = nodeHash(cur, s);
  return toHex(keccak(ROOT_DOMAIN, u8(leafCount, 2), fromHex(cur))) === root.toLowerCase();
}

// ---------------------------------------------------------------- Fiat-Shamir transcript
class Transcript {
  constructor(label) { this.parts = [utf8('TRANCHE1:FS:' + label)]; }
  add(...items) { for (const it of items) { const b = typeof it === 'string' ? utf8(it) : it; this.parts.push(u8(b.length, 4), b); } return this; }
  challenge() { return mod(BigInt(toHex(keccak(concatBytes(...this.parts))))); }
}

// ---------------------------------------------------------------- sigma proofs
// Prove knowledge of r with P = r*H
function proveDlogH(P, r, ts) {
  const k = randomScalar();
  const A = mul(H, k);
  const e = ts.add(pc(P), pc(A)).challenge();
  return { a: pc(A), z: hex32(mod(k + e * r)) };
}
function checkDlogH(P, proof, ts) {
  const A = pd(proof.a); const z = scalar(proof.z);
  const e = ts.add(pc(P), pc(A)).challenge();
  return eq(mul(H, z), add(A, mul(P, e)));
}
// OR proof: (P0 = r*H) OR (P1 = r*H). real in {0,1}
function proveOrH(P0, P1, r, real, ts) {
  const Ps = [P0, P1];
  const A = [null, null]; const e = [0n, 0n]; const z = [0n, 0n];
  const sim = 1 - real;
  e[sim] = randomScalar(); z[sim] = randomScalar();
  A[sim] = sub(mul(H, z[sim]), mul(Ps[sim], e[sim]));
  const k = randomScalar();
  A[real] = mul(H, k);
  const c = ts.add(pc(P0), pc(P1), pc(A[0]), pc(A[1])).challenge();
  e[real] = mod(c - e[sim]);
  z[real] = mod(k + e[real] * r);
  return { a0: pc(A[0]), a1: pc(A[1]), e0: hex32(e[0]), e1: hex32(e[1]), z0: hex32(z[0]), z1: hex32(z[1]) };
}
function checkOrH(P0, P1, pr, ts) {
  const A0 = pd(pr.a0), A1 = pd(pr.a1);
  const e0 = scalar(pr.e0), e1 = scalar(pr.e1), z0 = scalar(pr.z0), z1 = scalar(pr.z1);
  const c = ts.add(pc(P0), pc(P1), pc(A0), pc(A1)).challenge();
  if (mod(e0 + e1) !== c) return false;
  return eq(mul(H, z0), add(A0, mul(P0, e0))) && eq(mul(H, z1), add(A1, mul(P1, e1)));
}
// 4-way OR of conjunctions of two "X = r*H" statements. branches: [{X, Y, rx, ry}] length 4, real index.
function proveOr4(branches, real, ts) {
  const A = [], e = [], zx = [], zy = [], k = [];
  for (let j = 0; j < 4; j++) {
    if (j === real) { const kx = randomScalar(), ky = randomScalar(); k[j] = [kx, ky]; A[j] = [mul(H, kx), mul(H, ky)]; }
    else { e[j] = randomScalar(); zx[j] = randomScalar(); zy[j] = randomScalar(); A[j] = [sub(mul(H, zx[j]), mul(branches[j].X, e[j])), sub(mul(H, zy[j]), mul(branches[j].Y, e[j]))]; }
  }
  const flat = [];
  for (let j = 0; j < 4; j++) flat.push(pc(branches[j].X), pc(branches[j].Y), pc(A[j][0]), pc(A[j][1]));
  const c = ts.add(...flat).challenge();
  let sum = 0n; for (let j = 0; j < 4; j++) if (j !== real) sum += e[j];
  e[real] = mod(c - sum);
  zx[real] = mod(k[real][0] + e[real] * branches[real].rx);
  zy[real] = mod(k[real][1] + e[real] * branches[real].ry);
  return { a: A.map((p) => [pc(p[0]), pc(p[1])]), e: e.map(hex32), zx: zx.map(hex32), zy: zy.map(hex32) };
}
function checkOr4(branches, pr, ts) {
  if (!pr || !Array.isArray(pr.a) || pr.a.length !== 4) return false;
  const flat = []; const A = [];
  for (let j = 0; j < 4; j++) { A[j] = [pd(pr.a[j][0]), pd(pr.a[j][1])]; flat.push(pc(branches[j].X), pc(branches[j].Y), pc(A[j][0]), pc(A[j][1])); }
  const c = ts.add(...flat).challenge();
  let sum = 0n;
  for (let j = 0; j < 4; j++) {
    const ej = scalar(pr.e[j]); sum += ej;
    if (!eq(mul(H, scalar(pr.zx[j])), add(A[j][0], mul(branches[j].X, ej)))) return false;
    if (!eq(mul(H, scalar(pr.zy[j])), add(A[j][1], mul(branches[j].Y, ej)))) return false;
  }
  return mod(sum) === c;
}
// Non-zero proof: C1 = m*G + r1*H with m != 0, witnessed by C2 = m^-1*G + s*H.
// Proves knowledge of m, r1, t with C1 = m*G + r1*H and m*C2 - t*H = G.
function proveNonZero(C1, m, r1, C2, s, ts) {
  const t = mod(m * s);
  const a = randomScalar(), u1 = randomScalar(), u2 = randomScalar();
  const A1 = add(mul(G, a), mul(H, u1));
  const A2 = sub(mul(C2, a), mul(H, u2));
  const e = ts.add(pc(C1), pc(C2), pc(A1), pc(A2)).challenge();
  return { a1: pc(A1), a2: pc(A2), zm: hex32(mod(a + e * m)), zr: hex32(mod(u1 + e * r1)), zt: hex32(mod(u2 + e * t)) };
}
function checkNonZero(C1, C2, pr, ts) {
  const A1 = pd(pr.a1), A2 = pd(pr.a2);
  const zm = scalar(pr.zm), zr = scalar(pr.zr), zt = scalar(pr.zt);
  const e = ts.add(pc(C1), pc(C2), pc(A1), pc(A2)).challenge();
  if (!eq(add(mul(G, zm), mul(H, zr)), add(A1, mul(C1, e)))) return false;
  return eq(sub(mul(C2, zm), mul(H, zt)), add(A2, mul(G, e)));
}
const hex32 = (x) => '0x' + mod(x).toString(16).padStart(64, '0');
function scalar(h) { const v = BigInt(h); if (v < 0n || v >= N) throw new Error('scalar out of range'); return v; }

// Range proof: C commits to v in [0, 2^RANGE_BITS)
function proveRange(C, v, r, ts) {
  const bits = []; const Bc = [];
  let sumR = 0n;
  for (let j = 0; j < RANGE_BITS; j++) {
    const b = Number((BigInt(v) >> BigInt(j)) & 1n);
    let s = randomScalar();
    if (j === RANGE_BITS - 1) {
      // choose last blinding so that sum 2^j s_j = r
      const inv = Pt.Fn.inv(mod(1n << BigInt(j)));
      s = mod((r - sumR) * inv);
    } else sumR = mod(sumR + (1n << BigInt(j)) * s);
    bits.push({ b, s });
    Bc.push(commit(b, s));
  }
  const proofs = bits.map((bt, j) => proveOrH(Bc[j], sub(Bc[j], G), bt.s, bt.b, ts.add('bit', String(j))));
  return { bits: Bc.map(pc), proofs };
}
function checkRange(C, rp, ts) {
  if (!rp || !Array.isArray(rp.bits) || rp.bits.length !== RANGE_BITS || rp.proofs.length !== RANGE_BITS) return false;
  let acc = Pt.ZERO;
  for (let j = 0; j < RANGE_BITS; j++) {
    const B = pd(rp.bits[j]);
    if (!checkOrH(B, sub(B, G), rp.proofs[j], ts.add('bit', String(j)))) return false;
    acc = add(acc, mul(B, 1n << BigInt(j)));
  }
  return eq(acc, C);
}

// ---------------------------------------------------------------- basket sealing
export function sealBasket({ basketId, name, positions, policy, secrets }) {
  const pol = normalizePolicy(policy);
  if (!Array.isArray(positions) || positions.length < 2 || positions.length > 16) throw new Error('a basket needs 2 to 16 positions');
  const ps = positions.map((p, i) => normalizePosition(p, i));
  const sealed = ps.map((p, i) => {
    const prev = secrets && secrets[i];
    const salt = prev?.salt ?? randomSalt();
    const rw = prev?.rw ? BigInt(prev.rw) : randomScalar();
    const rt = prev?.rt ? BigInt(prev.rt) : randomScalar();
    const rc = prev?.rc ? BigInt(prev.rc) : randomScalar();
    const cw = pc(commit(p.weightBps, rw));
    const ct = pc(commit(addrScalar(p.token), rt));
    const cc = pc(commit(CATEGORIES.indexOf(p.category), rc));
    const leaf = leafHash(p, { salt, cw, ct, cc });
    return { ...p, salt, rw: rw.toString(), rt: rt.toString(), rc: rc.toString(), cw, ct, cc, leaf };
  });
  const tree = buildMerkle(sealed.map((s) => s.leaf));
  return {
    basketId: basketId || 'TR-BASKET',
    name: name || 'Untitled basket',
    policy: pol,
    policyHash: policyHash(pol),
    positions: sealed,
    leaves: sealed.map((s) => s.leaf),
    root: tree.root,
    tree,
  };
}

export function anchorPayload(basket) {
  return ANCHOR_PREFIX + basket.root.slice(2).toLowerCase() + basket.policyHash.slice(2).toLowerCase();
}
export function encodeAnchorCalldata(payload) { return toHex(utf8(payload)); }
export function decodeAnchorCalldata(data) {
  const bytes = fromHex(data);
  const text = new TextDecoder().decode(bytes);
  if (!text.startsWith(ANCHOR_PREFIX)) return null;
  const body = text.slice(ANCHOR_PREFIX.length);
  if (!/^[0-9a-f]{128}$/.test(body)) return null;
  return { prefix: ANCHOR_PREFIX, merkleRoot: '0x' + body.slice(0, 64), policyHash: '0x' + body.slice(64) };
}

// ---------------------------------------------------------------- policy proof (zero-knowledge)
function policyContext(root, polHash, count) { return [root.toLowerCase(), polHash.toLowerCase(), String(count)]; }

export function provePolicy(basket) {
  const ev = evaluatePolicy(basket.positions, basket.policy);
  if (!ev.ok) { const err = new Error('basket violates policy: ' + Object.entries(ev.checks).filter(([, v]) => !v).map(([k]) => k).join(', ')); err.evaluation = ev; throw err; }
  const pol = basket.policy;
  const ps = basket.positions;
  const n = ps.length;
  const ctx = policyContext(basket.root, basket.policyHash, n);
  const slots = ps.map((p) => ({ index: p.index, leaf: p.leaf, cw: p.cw, ct: p.ct, cc: p.cc, path: merklePath(basket.tree, p.index) }));
  const ts = (label) => new Transcript(label).add(...ctx, JSON.stringify(slots), canonicalPolicy(pol));

  const Cw = ps.map((p) => pd(p.cw)), Ct = ps.map((p) => pd(p.ct)), Cc = ps.map((p) => pd(p.cc));
  const rw = ps.map((p) => BigInt(p.rw)), rt = ps.map((p) => BigInt(p.rt)), rc = ps.map((p) => BigInt(p.rc));

  // 1. weights sum to 10000
  const sumR = rw.reduce((a, b) => mod(a + b), 0n);
  let S = Pt.ZERO; for (const c of Cw) S = add(S, c);
  const sumProof = proveDlogH(sub(S, mul(G, BigInt(TOTAL_BPS))), sumR, ts('sum'));

  // 2. concentration: each weight in [0, cap]
  const concentration = ps.map((p, i) => ({
    upper: proveRange(Cw[i], p.weightBps, rw[i], ts('cap-upper').add(String(i))),
    lower: proveRange(sub(mul(G, BigInt(pol.maxWeightBps)), Cw[i]), pol.maxWeightBps - p.weightBps, mod(-rw[i]), ts('cap-lower').add(String(i))),
  }));

  // 3. category bits
  const categoryBits = ps.map((p, i) => proveOrH(Cc[i], sub(Cc[i], G), rc[i], CATEGORIES.indexOf(p.category), ts('cat-bit').add(String(i))));

  // 4. stock exposure s_i = c_i * w_i, with fresh blinding
  const rs = ps.map(() => randomScalar());
  const Sc = ps.map((p, i) => commit(p.category === 'stock-meme' ? p.weightBps : 0, rs[i]));
  const stockLinks = ps.map((p, i) => {
    const c = CATEGORIES.indexOf(p.category);
    const d = mod(rs[i] - rw[i]);
    const branches = [
      { X: Cc[i], Y: Sc[i], rx: rc[i], ry: rs[i] },                         // c=0, s=0
      { X: Cc[i], Y: sub(Sc[i], Cw[i]), rx: rc[i], ry: d },                 // c=0, s=w
      { X: sub(Cc[i], G), Y: Sc[i], rx: rc[i], ry: rs[i] },                 // c=1, s=0
      { X: sub(Cc[i], G), Y: sub(Sc[i], Cw[i]), rx: rc[i], ry: d },         // c=1, s=w
    ];
    return proveOr4(branches, c === 1 ? 3 : 0, ts('stock-link').add(String(i)));
  });
  let SS = Pt.ZERO; for (const c of Sc) SS = add(SS, c);
  const sumRs = rs.reduce((a, b) => mod(a + b), 0n);
  const stockMin = pol.minStockMemeBps > 0 ? proveRange(sub(SS, mul(G, BigInt(pol.minStockMemeBps))), ev.stockMemeBps - pol.minStockMemeBps, sumRs, ts('stock-min')) : null;
  // four exposure = total - stock = 10000 - stock
  const fourMin = pol.minFourMemeBps > 0 ? proveRange(sub(mul(G, BigInt(TOTAL_BPS - pol.minFourMemeBps)), SS), ev.fourMemeBps - pol.minFourMemeBps, mod(-sumRs), ts('four-min')) : null;

  // 5. exclusion: token_i != flagged_j
  const exclusion = ps.map((p, i) => pol.flaggedTokens.map((f, j) => {
    const m = mod(addrScalar(p.token) - addrScalar(f));
    const inv = Pt.Fn.inv(m);
    const s = randomScalar();
    const C2 = commit(inv, s);
    const D = sub(Ct[i], mul(G, addrScalar(f)));
    const proof = proveNonZero(D, m, rt[i], C2, s, ts('exclusion').add(String(i), String(j)));
    return { inverse: pc(C2), proof };
  }));

  return {
    type: 'tranche-policy-proof',
    version: VERSION,
    basketId: basket.basketId,
    root: basket.root,
    policy: pol,
    policyHash: basket.policyHash,
    positionCount: n,
    slots,
    sumProof,
    concentration,
    categoryBits,
    stockCommitments: Sc.map(pc),
    stockLinks,
    stockMin,
    fourMin,
    exclusion,
  };
}

// Verifies the zero-knowledge policy proof. Returns a list of named checks.
export function verifyPolicyProof(pp) {
  const out = [];
  const push = (id, label, ok, detail) => out.push({ id, label, ok: !!ok, detail: detail || '' });
  try {
    if (!pp || pp.type !== 'tranche-policy-proof' || pp.version !== VERSION) { push('policy-format', 'Policy proof format', false, 'not a Tranche policy proof'); return out; }
    const pol = normalizePolicy(pp.policy);
    const ph = policyHash(pol);
    push('policy-hash', 'Policy hash matches the stated policy', ph === String(pp.policyHash).toLowerCase(), ph);
    const n = pp.positionCount;
    if (!Number.isInteger(n) || n < 2 || n > 16 || pp.slots.length !== n) { push('policy-slots', 'Policy proof slots', false, 'bad position count'); return out; }
    const leaves = pp.slots.map((s) => String(s.leaf).toLowerCase());
    const pathsOk = pp.slots.every((s, i) => s.index === i && verifyMerklePath(s.leaf, s.path, pp.root, n));
    push('policy-slots', 'Every sealed slot is committed under the basket root', pathsOk, n + ' slots');
    const ctx = policyContext(pp.root, pp.policyHash, n);
    const ts = (label) => new Transcript(label).add(...ctx, JSON.stringify(pp.slots), canonicalPolicy(pol));
    const Cw = pp.slots.map((s) => pd(s.cw)), Ct = pp.slots.map((s) => pd(s.ct)), Cc = pp.slots.map((s) => pd(s.cc));

    let S = Pt.ZERO; for (const c of Cw) S = add(S, c);
    push('policy-sum', 'Weights sum to exactly 10,000 bps (zero-knowledge)', checkDlogH(sub(S, mul(G, BigInt(TOTAL_BPS))), pp.sumProof, ts('sum')), 'sum of Pedersen weight commitments');

    const capOk = pp.concentration.length === n && pp.concentration.every((c, i) =>
      checkRange(Cw[i], c.upper, ts('cap-upper').add(String(i))) &&
      checkRange(sub(mul(G, BigInt(pol.maxWeightBps)), Cw[i]), c.lower, ts('cap-lower').add(String(i))));
    push('policy-cap', 'No position exceeds the ' + (pol.maxWeightBps / 100).toFixed(2) + '% concentration cap (zero-knowledge)', capOk, '14-bit range proofs per slot');

    const catOk = pp.categoryBits.length === n && pp.categoryBits.every((pr, i) => checkOrH(Cc[i], sub(Cc[i], G), pr, ts('cat-bit').add(String(i))));
    const Sc = pp.stockCommitments.map(pd);
    const linkOk = catOk && Sc.length === n && pp.stockLinks.length === n && pp.stockLinks.every((pr, i) => {
      const branches = [
        { X: Cc[i], Y: Sc[i] }, { X: Cc[i], Y: sub(Sc[i], Cw[i]) },
        { X: sub(Cc[i], G), Y: Sc[i] }, { X: sub(Cc[i], G), Y: sub(Sc[i], Cw[i]) },
      ];
      return checkOr4(branches, pr, ts('stock-link').add(String(i)));
    });
    let SS = Pt.ZERO; for (const c of Sc) SS = add(SS, c);
    let stockOk = linkOk, fourOk = linkOk;
    if (pol.minStockMemeBps > 0) stockOk = linkOk && checkRange(sub(SS, mul(G, BigInt(pol.minStockMemeBps))), pp.stockMin, ts('stock-min'));
    if (pol.minFourMemeBps > 0) fourOk = linkOk && checkRange(sub(mul(G, BigInt(TOTAL_BPS - pol.minFourMemeBps)), SS), pp.fourMin, ts('four-min'));
    push('policy-stock', pol.minStockMemeBps > 0 ? 'Stock Meme exposure is at least ' + (pol.minStockMemeBps / 100).toFixed(2) + '% (zero-knowledge)' : 'Stock Meme minimum not required by this policy', stockOk, linkOk ? 'category bits bound to exposure' : 'category link failed');
    push('policy-four', pol.minFourMemeBps > 0 ? 'Four.meme exposure is at least ' + (pol.minFourMemeBps / 100).toFixed(2) + '% (zero-knowledge)' : 'Four.meme minimum not required by this policy', fourOk, '');

    let exOk = pp.exclusion.length === n;
    let pairs = 0;
    for (let i = 0; i < n && exOk; i++) {
      if (!pp.exclusion[i] || pp.exclusion[i].length !== pol.flaggedTokens.length) { exOk = false; break; }
      for (let j = 0; j < pol.flaggedTokens.length; j++) {
        const item = pp.exclusion[i][j];
        const D = sub(Ct[i], mul(G, addrScalar(pol.flaggedTokens[j])));
        if (!checkNonZero(D, pd(item.inverse), item.proof, ts('exclusion').add(String(i), String(j)))) { exOk = false; break; }
        pairs++;
      }
    }
    push('policy-exclusion', pol.flaggedTokens.length ? 'No position holds a token on the exclusion list (' + pol.flaggedTokens.length + ' listed, zero-knowledge)' : 'Exclusion list is empty', exOk, pairs + ' non-membership proofs');
  } catch (e) {
    push('policy-error', 'Policy proof could not be parsed', false, String(e.message || e));
  }
  return out;
}

// ---------------------------------------------------------------- selective disclosure receipts
export function issueReceipt(basket, index, policyProof, anchor) {
  const p = basket.positions[index];
  if (!p) throw new Error('no position at index ' + index);
  return {
    type: 'tranche-selective-receipt',
    version: VERSION,
    basketId: basket.basketId,
    basketName: basket.name,
    root: basket.root,
    policyHash: basket.policyHash,
    positionCount: basket.positions.length,
    disclosed: {
      index: p.index, symbol: p.symbol, token: p.token, category: p.category, weightBps: p.weightBps, referencePrice: p.referencePrice,
      salt: p.salt, rw: '0x' + BigInt(p.rw).toString(16).padStart(64, '0'), rt: '0x' + BigInt(p.rt).toString(16).padStart(64, '0'), rc: '0x' + BigInt(p.rc).toString(16).padStart(64, '0'),
      cw: p.cw, ct: p.ct, cc: p.cc, leaf: p.leaf,
    },
    merklePath: merklePath(basket.tree, index),
    policyProof,
    anchor: anchor || null,
  };
}

// Full receipt verification that does not need the network. The anchor check against BSC is done by the app.
export function verifyReceipt(receipt) {
  const checks = [];
  const push = (id, label, ok, detail) => checks.push({ id, label, ok: !!ok, detail: detail || '' });
  try {
    const fmt = receipt && receipt.type === 'tranche-selective-receipt' && receipt.version === VERSION && receipt.disclosed && Array.isArray(receipt.merklePath) && receipt.policyProof;
    push('format', 'Receipt format is tranche-selective-receipt v1', fmt, fmt ? receipt.basketId : 'unexpected structure');
    if (!fmt) return { ok: false, checks };
    const d = receipt.disclosed;
    const p = normalizePosition(d, d.index);
    const rw = scalar(d.rw), rt = scalar(d.rt), rc = scalar(d.rc);
    if (fromHex(d.salt).length !== 32) throw new Error('salt must be 32 bytes');
    const cw = pc(commit(p.weightBps, rw)), ct = pc(commit(addrScalar(p.token), rt)), cc = pc(commit(CATEGORIES.indexOf(p.category), rc));
    const pedOk = cw === d.cw.toLowerCase() && ct === d.ct.toLowerCase() && cc === d.cc.toLowerCase();
    push('pedersen', 'Disclosed weight, token and category open their Pedersen commitments', pedOk, pedOk ? 'blinding factors match' : 'opening does not match commitment');
    const leaf = leafHash(p, { salt: d.salt, cw: d.cw, ct: d.ct, cc: d.cc });
    const leafOk = leaf === d.leaf.toLowerCase();
    push('leaf', 'Salted leaf commitment recomputes from the disclosed position', leafOk, leaf);
    const n = receipt.positionCount;
    const pathOk = Number.isInteger(n) && verifyMerklePath(leaf, receipt.merklePath, receipt.root, n);
    push('merkle', 'Merkle path leads from the leaf to the basket root', pathOk, receipt.root);
    const pp = receipt.policyProof;
    const slot = pp.slots && pp.slots[d.index];
    const slotOk = !!slot && slot.leaf.toLowerCase() === leaf && slot.cw.toLowerCase() === d.cw.toLowerCase() && slot.ct.toLowerCase() === d.ct.toLowerCase() && slot.cc.toLowerCase() === d.cc.toLowerCase()
      && pp.root.toLowerCase() === receipt.root.toLowerCase() && pp.positionCount === n && String(pp.policyHash).toLowerCase() === String(receipt.policyHash).toLowerCase();
    push('slot', 'Disclosed position occupies its sealed slot in the policy proof', slotOk, 'slot #' + d.index);
    const polChecks = verifyPolicyProof(pp);
    for (const c of polChecks) checks.push(c);
    const pol = normalizePolicy(pp.policy);
    const localOk = p.weightBps <= pol.maxWeightBps && !pol.flaggedTokens.includes(p.token);
    push('disclosed-policy', 'Disclosed position itself respects the cap and the exclusion list', localOk, (p.weightBps / 100).toFixed(2) + '% vs cap ' + (pol.maxWeightBps / 100).toFixed(2) + '%');
    if (receipt.anchor) {
      const dec = decodeAnchorCalldata(receipt.anchor.calldata || '');
      const aOk = !!dec && dec.merkleRoot === receipt.root.toLowerCase() && dec.policyHash === String(receipt.policyHash).toLowerCase();
      push('anchor-payload', 'Anchor calldata encodes TRANCHE1: + this root + this policy hash', aOk, dec ? dec.merkleRoot : 'calldata is not a Tranche anchor');
    }
  } catch (e) {
    push('parse', 'Receipt could not be parsed', false, String(e.message || e));
  }
  return { ok: checks.every((c) => c.ok), checks };
}

export function formatBps(bps) { return (Number(bps) / 100).toFixed(2) + '%'; }

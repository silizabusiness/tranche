import * as E from '../src/engine.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (h, a = 10, b = 8) => (h && h.length > a + b + 2 ? h.slice(0, a) + '…' + h.slice(-b) : h || '—');
const pct = (bps) => (Number(bps) / 100).toFixed(2) + '%';

const MAINNET = E.BSC_MAINNET_RPC;
const TESTNET = E.BSC_TESTNET_RPC;
const ISSUER = '0x5b99ad394fdcfbbb69692c8743fd3f16aa46a94d';
const TOKEN_MANAGER_2 = '0x5c952063c7fc8610FFDB798152D69F0B9550762b';

const CONTRACTS = [
  { name: 'Four.meme TokenManager2 (V2)', net: 'main', address: TOKEN_MANAGER_2, doc: 'four-meme-community/fourmeme-docs' },
  { name: 'Four.meme TokenManager (V1)', net: 'main', address: '0xEC4549caDcE5DA21Df6E6422d448034B5233bFbC', doc: 'four-meme-community/fourmeme-docs' },
  { name: 'Four.meme TokenManagerHelper3', net: 'main', address: '0xF251F83e40a78868FcfA3FA4599Dad6494E46034', doc: 'four-meme-community/fourmeme-docs' },
  { name: 'OpenFour Registry', net: 'main', address: '0x912CEf0C3aE9Ab6eB3Ec87cab69371cFb317Ab94', doc: 'openfour-docs integration guide', call: 'openFourCore()' },
  { name: 'OpenFour Core', net: 'main', address: '0xebe7b6C1089D9F72aD07f34E36d898e44E5e27f3', doc: 'openfour-docs integration guide' },
  { name: 'OpenFour FeeRouter', net: 'main', address: '0x7383B244B416Db16Aa9dd0AB7C296Aa60255B9A2', doc: 'openfour-docs integration guide' },
  { name: 'OpenFour Registry', net: 'test', address: '0xE5014c0616e528B0ABF7CC120A58032c1FbE7060', doc: 'openfour-docs fork-deploy source', call: 'openFourCore()' },
  { name: 'OpenFour Core', net: 'test', address: '0xd6DAC7815A3B007822E0829bcDB3f193041285Db', doc: 'openfour-docs fork-deploy source' },
  { name: 'OpenFour Tools', net: 'test', address: '0xdECbE01E91A3c0Abf841d3E32c1587a3b62E38c6', doc: 'openfour-docs fork-deploy source' },
  { name: 'Stock4 quote BNC4 (test)', net: 'test', address: '0xB179cBFdE44a9960Dd6C88bC3D163d36C65ae7C9', doc: 'openfour-docs fork-deploy README' },
];

const state = {
  demo: null,
  positions: [],
  policy: null,
  name: '',
  id: '',
  sealed: null,
  policyProof: null,
  selected: 0,
  receipt: null,
  verifyOriginal: null,
};

// ------------------------------------------------------------ navigation
function show(view) {
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  if (location.hash.slice(1) !== view) history.replaceState(null, '', '#' + view);
  window.scrollTo(0, 0);
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => show(t.dataset.view)));
document.querySelectorAll('[data-nav]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); show(a.dataset.nav); }));

// ------------------------------------------------------------ rpc
async function rpc(url, method, params = []) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  if (!res.ok) throw new Error('RPC HTTP ' + res.status);
  const j = await res.json();
  if (j.error) throw new Error(j.error.message || 'RPC error');
  return j.result;
}
const selector = (sig) => '0x' + Array.from(E.keccak(sig).slice(0, 4)).map((b) => b.toString(16).padStart(2, '0')).join('');

// ------------------------------------------------------------ builder
function readPolicyFromForm() {
  const flagged = $('pol-flagged').value.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  return E.normalizePolicy({ maxWeightBps: Number($('pol-max').value), minStockMemeBps: Number($('pol-stock').value || 0), minFourMemeBps: Number($('pol-four').value || 0), flaggedTokens: flagged });
}
function fillPolicyForm(p) {
  $('pol-max').value = p.maxWeightBps;
  $('pol-stock').value = p.minStockMemeBps;
  $('pol-four').value = p.minFourMemeBps;
  $('pol-flagged').value = p.flaggedTokens.join('\n');
}
function readPositionsFromTable() {
  return [...$('positions-body').querySelectorAll('tr')].map((tr) => ({
    symbol: tr.querySelector('[data-f=symbol]').value.trim(),
    token: tr.querySelector('[data-f=token]').value.trim(),
    category: tr.querySelector('[data-f=category]').value,
    weightBps: Number(tr.querySelector('[data-f=weightBps]').value),
    referencePrice: tr.querySelector('[data-f=referencePrice]').value.trim() || '0',
    quote: tr.dataset.quote || '',
  }));
}
function renderPositions() {
  $('positions-body').innerHTML = state.positions.map((p, i) => `<tr data-i="${i}" data-quote="${esc(p.quote || '')}">
    <td class="idx">${i}</td>
    <td><input data-f="symbol" value="${esc(p.symbol)}" aria-label="Symbol ${i}" /></td>
    <td class="tok"><input data-f="token" value="${esc(p.token)}" spellcheck="false" aria-label="Token ${i}" /></td>
    <td><select data-f="category" aria-label="Category ${i}"><option value="four-meme" ${p.category === 'four-meme' ? 'selected' : ''}>Four.meme</option><option value="stock-meme" ${p.category === 'stock-meme' ? 'selected' : ''}>Stock Meme</option></select></td>
    <td class="num"><input data-f="weightBps" type="number" min="0" max="10000" step="1" value="${esc(p.weightBps)}" aria-label="Weight ${i}" /></td>
    <td class="price"><input data-f="referencePrice" value="${esc(p.referencePrice)}" aria-label="Reference price ${i}" /></td>
    <td><button class="icon-btn" type="button" data-remove="${i}" title="Remove position" aria-label="Remove position ${i}">×</button></td>
  </tr>`).join('');
  refreshPolicy();
}
function setStatus(id, msg, kind) { const el = $(id); el.textContent = msg; el.className = 'status' + (kind ? ' ' + kind : ''); }
function checkItem(ok, label, detail) {
  return `<li class="${ok ? 'pass' : 'fail'}"><span class="mark">${ok ? '✓' : '✕'}</span><span><span class="lbl">${esc(label)}</span>${detail ? `<span class="det">${esc(detail)}</span>` : ''}</span></li>`;
}
function refreshPolicy() {
  let positions;
  try { positions = readPositionsFromTable(); state.positions = positions; } catch { return; }
  const total = positions.reduce((a, p) => a + (Number.isFinite(p.weightBps) ? p.weightBps : 0), 0);
  $('alloc').innerHTML = positions.map((p) => {
    const w = total > 0 ? (Math.max(0, p.weightBps) / Math.max(total, 10000)) * 100 : 0;
    return `<div class="${p.category === 'stock-meme' ? 'stock' : ''}" style="width:${w}%;background:${p.category === 'stock-meme' ? 'linear-gradient(180deg,#D5DCE6,#9AA5B5)' : 'linear-gradient(180deg,#5EEAD4,#1fb6a3)'}" title="${esc(p.symbol)} ${pct(p.weightBps)}">${w > 7 ? esc(p.symbol) : ''}</div>`;
  }).join('');
  $('alloc-total').textContent = `Total ${total.toLocaleString('en-US')} bps · ${positions.length} positions`;
  let policy;
  try { policy = readPolicyFromForm(); } catch (e) {
    $('policy-checks').innerHTML = checkItem(false, 'Policy inputs are invalid', e.message);
    $('policy-state').textContent = 'Invalid'; $('policy-state').className = 'chip bad';
    return null;
  }
  state.policy = policy;
  let ev;
  try { ev = E.evaluatePolicy(positions, policy); } catch (e) {
    $('policy-checks').innerHTML = checkItem(false, 'Basket inputs are invalid', e.message);
    $('policy-state').textContent = 'Invalid'; $('policy-state').className = 'chip bad';
    return null;
  }
  const rows = [
    [ev.checks.weightSum, 'Weights sum to 10,000 bps', `sum = ${ev.sumBps} bps`],
    [ev.checks.concentration, `No token above ${pct(policy.maxWeightBps)}`, ev.overCap.length ? 'over cap at #' + ev.overCap.join(', #') : 'largest = ' + pct(Math.max(...positions.map((p) => p.weightBps)))],
    [ev.checks.exclusion, `No token on the exclusion list (${policy.flaggedTokens.length})`, ev.flaggedHits.length ? 'flagged at #' + ev.flaggedHits.join(', #') : 'clear'],
    [ev.checks.stockMemeMinimum, `Stock Meme exposure ≥ ${pct(policy.minStockMemeBps)}`, 'stock meme = ' + pct(ev.stockMemeBps)],
    [ev.checks.fourMemeMinimum, `Four.meme exposure ≥ ${pct(policy.minFourMemeBps)}`, 'four.meme = ' + pct(ev.fourMemeBps)],
    [ev.checks.distinctTokens && ev.checks.positionCount, 'Distinct tokens, 2 to 16 positions', positions.length + ' positions'],
  ];
  $('policy-checks').innerHTML = rows.map(([ok, l, d]) => checkItem(ok, l, d)).join('');
  $('policy-state').textContent = ev.ok ? 'Policy satisfied' : 'Policy violated';
  $('policy-state').className = 'chip ' + (ev.ok ? 'ok' : 'bad');
  return ev;
}
$('positions-body').addEventListener('input', () => { invalidateSeal(); refreshPolicy(); });
$('positions-body').addEventListener('click', (e) => {
  const b = e.target.closest('[data-remove]'); if (!b) return;
  state.positions = readPositionsFromTable();
  if (state.positions.length <= 2) { setStatus('builder-status', 'A basket needs at least 2 positions.', 'err'); return; }
  state.positions.splice(Number(b.dataset.remove), 1);
  invalidateSeal(); renderPositions();
});
['pol-max', 'pol-stock', 'pol-four', 'pol-flagged', 'basket-name', 'basket-id'].forEach((id) => $(id).addEventListener('input', () => { invalidateSeal(); refreshPolicy(); }));

function invalidateSeal() {
  if (!state.sealed) return;
  state.sealed = null; state.policyProof = null; state.receipt = null;
  $('out-root').textContent = 'Basket edited — seal again';
  $('out-policy').textContent = '—'; $('out-payload').textContent = '—'; $('out-anchor').textContent = '—';
}

$('btn-add').addEventListener('click', () => {
  state.positions = readPositionsFromTable();
  if (state.positions.length >= 16) { setStatus('builder-status', 'A basket holds at most 16 positions.', 'err'); return; }
  state.positions.push({ symbol: '', token: '', category: 'four-meme', weightBps: 0, referencePrice: '0' });
  invalidateSeal(); renderPositions();
  setStatus('builder-status', 'New empty position added. Fill symbol, contract, category and weight.', '');
});

function loadDemo() {
  const d = state.demo.demo;
  state.positions = d.positions.map((p) => ({ symbol: p.symbol, token: p.token, category: p.category, weightBps: p.weightBps, referencePrice: p.referencePrice, quote: p.quote }));
  state.name = d.name; state.id = d.basketId;
  $('basket-name').value = d.name; $('basket-id').value = d.basketId;
  fillPolicyForm(d.policy);
  renderPositions();
}
$('btn-demo').addEventListener('click', () => { loadDemo(); invalidateSeal(); setStatus('builder-status', 'Anchored demo basket loaded: 4 Four.meme tokens and 2 Stock Meme tokens, verified live against TokenManager2.', 'ok'); });

function csvEscape(v) { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('btn-export').addEventListener('click', () => {
  const rows = readPositionsFromTable();
  const csv = ['symbol,token,category,weightBps,referencePrice', ...rows.map((p) => [p.symbol, p.token, p.category, p.weightBps, p.referencePrice].map(csvEscape).join(','))].join('\n') + '\n';
  download((($('basket-id').value || 'tranche-basket').replace(/[^\w-]+/g, '_')) + '.csv', csv, 'text/csv');
  setStatus('builder-status', `Downloaded ${rows.length} positions as CSV.`, 'ok');
});
function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const split = (line) => { const out = []; let cur = ''; let q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map((s) => s.trim()); };
  const header = split(lines[0]).map((h) => h.toLowerCase());
  const idx = (n) => header.indexOf(n);
  for (const n of ['symbol', 'token', 'category', 'weightbps']) if (idx(n) < 0) throw new Error('CSV header must include symbol, token, category, weightBps');
  return lines.slice(1).map((l) => { const c = split(l); return { symbol: c[idx('symbol')], token: c[idx('token')], category: c[idx('category')].toLowerCase().replace(/\s+/g, '-'), weightBps: Number(c[idx('weightbps')]), referencePrice: idx('referenceprice') >= 0 ? c[idx('referenceprice')] : '0' }; });
}
$('btn-import').addEventListener('click', () => $('csv-file').click());
$('csv-file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const rows = parseCsv(await f.text());
    if (rows.length < 2 || rows.length > 16) throw new Error('CSV must contain 2 to 16 positions');
    rows.forEach((r, i) => E.normalizePosition(r, i));
    state.positions = rows; invalidateSeal(); renderPositions();
    setStatus('builder-status', `Imported ${rows.length} positions from ${f.name}.`, 'ok');
  } catch (err) { setStatus('builder-status', 'Import failed: ' + err.message, 'err'); }
  e.target.value = '';
});

function isDemoBasket(sealed) {
  return sealed.root === state.demo.demo.root && sealed.policyHash === state.demo.demo.policyHash;
}
async function sealCurrent({ silent } = {}) {
  const ev = refreshPolicy();
  if (!ev) throw new Error('Fix the highlighted inputs first.');
  if (!ev.ok) throw new Error('The basket does not satisfy its policy, so no policy proof can be produced.');
  const positions = readPositionsFromTable();
  const d = state.demo.demo;
  const sameAsDemo = JSON.stringify(positions.map((p) => [p.symbol, p.token.toLowerCase(), p.category, p.weightBps, p.referencePrice])) === JSON.stringify(d.positions.map((p) => [p.symbol, p.token.toLowerCase(), p.category, p.weightBps, p.referencePrice]))
    && E.policyHash(state.policy) === d.policyHash;
  const secrets = sameAsDemo ? d.positions.map((p) => ({ salt: p.salt, rw: p.rw, rt: p.rt, rc: p.rc })) : undefined;
  const sealed = E.sealBasket({ basketId: $('basket-id').value.trim() || 'TR-BASKET', name: $('basket-name').value.trim() || 'Untitled basket', positions, policy: state.policy, secrets });
  if (!silent) setStatus('builder-status', 'Sealing basket and generating the zero-knowledge policy proof…', '');
  await new Promise((r) => setTimeout(r, 30));
  const proof = sameAsDemo ? state.demo.policyProof : E.provePolicy(sealed);
  state.sealed = sealed; state.policyProof = proof;
  $('out-root').textContent = sealed.root;
  $('out-policy').textContent = sealed.policyHash;
  const payload = E.anchorPayload(sealed);
  $('out-payload').textContent = payload;
  if (isDemoBasket(sealed)) {
    const a = d.anchor;
    $('out-anchor').innerHTML = `Anchored · block ${a.blockNumber.toLocaleString('en-US')} · <a href="${esc(a.explorer)}" target="_blank" rel="noopener">${esc(short(a.txHash, 12, 10))}</a>`;
  } else {
    $('out-anchor').textContent = 'Not anchored. Payload ready for a BSC testnet self-transaction (scripts/anchor.mjs).';
  }
  state.selected = Math.min(state.selected, sealed.positions.length - 1);
  renderProofs();
  return sealed;
}
$('btn-seal').addEventListener('click', async () => {
  $('btn-seal').disabled = true;
  try { const s = await sealCurrent(); setStatus('builder-status', `Basket sealed. Root ${short(s.root, 14, 10)}. Policy proof generated and attached to every receipt.`, 'ok'); }
  catch (e) { setStatus('builder-status', e.message, 'err'); }
  finally { $('btn-seal').disabled = false; }
});
$('btn-copy-payload').addEventListener('click', async () => {
  if (!state.sealed) { setStatus('builder-status', 'Seal the basket first.', 'err'); return; }
  await copyText(E.anchorPayload(state.sealed));
  setStatus('builder-status', 'Anchor payload copied.', 'ok');
});
$('btn-download-basket').addEventListener('click', () => {
  if (!state.sealed) { setStatus('builder-status', 'Seal the basket first.', 'err'); return; }
  const s = state.sealed;
  const out = { basketId: s.basketId, name: s.name, policy: s.policy, policyHash: s.policyHash, root: s.root, anchorPayload: E.anchorPayload(s), positions: s.positions, policyProof: state.policyProof };
  download(`${s.basketId}-sealed.json`, JSON.stringify(out, null, 2));
  setStatus('builder-status', 'Sealed basket downloaded. It contains the salts, so keep it private to the manager.', 'ok');
});
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
}

// ------------------------------------------------------------ proofs
function anchorFor(sealed) {
  if (!isDemoBasket(sealed)) return null;
  const a = state.demo.demo.anchor;
  return { network: a.network, chainId: 97, txHash: a.txHash, blockNumber: a.blockNumber, from: a.from, to: a.to, calldata: a.calldata, explorer: a.explorer };
}
function renderProofs() {
  const s = state.sealed;
  if (!s) {
    $('slices').innerHTML = '<p class="muted">Seal a basket in Basket Builder to issue receipts.</p>';
    $('open-body').innerHTML = ''; $('receipt-json').value = ''; $('proofs-policy').innerHTML = '';
    $('proofs-basket').textContent = 'No sealed basket'; $('proofs-root').textContent = '';
    return;
  }
  $('proofs-basket').textContent = `${s.name} · ${s.basketId}`;
  $('proofs-root').textContent = 'root ' + s.root;
  const sel = state.selected;
  $('slices').innerHTML = s.positions.map((p, i) => i === sel
    ? `<button class="slice open" type="button" data-slice="${i}"><span class="k">Tranche ${i} · open</span><span class="t">${esc(p.symbol)}</span><span class="s">${pct(p.weightBps)} · ${esc(p.category)}</span></button>`
    : `<button class="slice sealed" type="button" data-slice="${i}"><span class="k">Tranche ${i} · sealed</span><span class="t" aria-label="sealed"><i></i><i></i><i></i></span><span class="s">commitment ${esc(short(p.leaf, 8, 6))}</span></button>`).join('');
  const p = s.positions[sel];
  const receipt = E.issueReceipt(s, sel, state.policyProof, anchorFor(s));
  state.receipt = receipt;
  const path = receipt.merklePath;
  $('open-chip').textContent = `Position #${sel} of ${s.positions.length}`;
  $('open-body').innerHTML = `
    <div class="pos-hero"><div><div class="sym">${esc(p.symbol)}</div><small><span class="cat ${esc(p.category)}">${p.category === 'stock-meme' ? 'Stock Meme' : 'Four.meme'}</span> · position #${sel}</small></div><div style="text-align:right"><div class="wt">${pct(p.weightBps)}</div><small>${p.weightBps} bps</small></div></div>
    <dl class="kv">
      <dt>Token contract</dt><dd>${esc(p.token)}</dd>
      <dt>Reference price</dt><dd>${esc(p.referencePrice)}${p.quote ? ' (quoted in ' + esc(p.quote) + ')' : ''}</dd>
      <dt>Salt (32 bytes)</dt><dd>${esc(p.salt)}</dd>
      <dt>Leaf commitment</dt><dd>${esc(p.leaf)}</dd>
      <dt>Weight commitment</dt><dd>${esc(p.cw)}</dd>
      <dt>Basket root</dt><dd>${esc(s.root)}</dd>
      <dt>Anchor</dt><dd>${receipt.anchor ? `<a href="${esc(receipt.anchor.explorer)}" target="_blank" rel="noopener">${esc(receipt.anchor.txHash)}</a>` : 'This basket is not anchored yet'}</dd>
    </dl>
    <div><span class="muted">Merkle path (${path.length} siblings)</span><div class="path">${path.map((h) => `<span>${esc(short(h, 10, 8))}</span>`).join('')}</div></div>
    <p class="muted small">Hidden from this receipt: ${s.positions.length - 1} other positions, their tokens, categories and weights. The policy proof shows the whole basket still obeys its policy.</p>`;
  const json = JSON.stringify(receipt, null, 2);
  $('receipt-json').value = json;
  $('receipt-size').textContent = `${(json.length / 1024).toFixed(1)} KB`;
  const checks = E.verifyPolicyProof(state.policyProof);
  $('proofs-policy').innerHTML = checks.map((c) => checkItem(c.ok, c.label, c.detail)).join('');
}
$('slices').addEventListener('click', (e) => { const b = e.target.closest('[data-slice]'); if (!b) return; state.selected = Number(b.dataset.slice); renderProofs(); });
$('btn-copy-receipt').addEventListener('click', async () => { if (!state.receipt) return; await copyText(JSON.stringify(state.receipt, null, 2)); $('btn-copy-receipt').textContent = 'Copied'; setTimeout(() => ($('btn-copy-receipt').textContent = 'Copy JSON'), 1200); });
$('btn-download-receipt').addEventListener('click', () => { if (!state.receipt) return; download(`${state.receipt.basketId}-receipt-${state.receipt.disclosed.index}.json`, JSON.stringify(state.receipt, null, 2)); });
$('btn-download-policy').addEventListener('click', () => { if (!state.policyProof) return; download(`${state.sealed.basketId}-policy-proof.json`, JSON.stringify(state.policyProof, null, 2)); });
$('btn-verify-proof').addEventListener('click', async () => {
  if (!state.receipt) return;
  $('verify-input').value = JSON.stringify(state.receipt, null, 2);
  state.verifyOriginal = $('verify-input').value;
  show('verify');
  await runVerify();
});

// ------------------------------------------------------------ verify
async function anchorChecks(receipt) {
  const out = [];
  const a = receipt.anchor;
  if (!a || !a.txHash) {
    out.push({ id: 'anchor-tx', label: 'Anchor transaction found on BSC testnet', ok: false, detail: 'receipt carries no anchor reference' });
    return out;
  }
  try {
    const [chainId, tx, rc] = await Promise.all([
      rpc(TESTNET, 'eth_chainId'),
      rpc(TESTNET, 'eth_getTransactionByHash', [a.txHash]),
      rpc(TESTNET, 'eth_getTransactionReceipt', [a.txHash]),
    ]);
    out.push({ id: 'anchor-chain', label: 'Live RPC is BSC testnet (chain ID 97)', ok: chainId === '0x61', detail: 'eth_chainId = ' + chainId });
    out.push({ id: 'anchor-tx', label: 'Anchor transaction found and successful on BSC testnet', ok: !!tx && !!rc && rc.status === '0x1', detail: tx ? `${a.txHash} · block ${Number(BigInt(tx.blockNumber))}` : 'transaction not found' });
    const input = tx ? tx.input.toLowerCase() : '';
    const dec = tx ? E.decodeAnchorCalldata(tx.input) : null;
    out.push({ id: 'anchor-calldata', label: 'On-chain calldata equals TRANCHE1: + this root + this policy hash', ok: !!dec && dec.merkleRoot === receipt.root.toLowerCase() && dec.policyHash === String(receipt.policyHash).toLowerCase() && input === String(a.calldata || input).toLowerCase(), detail: tx ? new TextDecoder().decode(E.fromHex(tx.input)).slice(0, 90) + '…' : '' });
    out.push({ id: 'anchor-sender', label: 'Anchor was sent by the issuer wallet to itself', ok: !!tx && tx.from.toLowerCase() === ISSUER && (tx.to || '').toLowerCase() === ISSUER, detail: tx ? 'from ' + tx.from : '' });
  } catch (e) {
    out.push({ id: 'anchor-rpc', label: 'Live BSC testnet RPC reachable', ok: false, detail: e.message });
  }
  return out;
}
async function runVerify() {
  const verdict = $('verdict');
  let receipt;
  try { receipt = JSON.parse($('verify-input').value); }
  catch (e) {
    $('verify-checks').innerHTML = checkItem(false, 'Receipt is valid JSON', e.message);
    verdict.className = 'verdict fail'; verdict.innerHTML = '<span>Rejected · invalid JSON</span>';
    $('check-count').textContent = '0 / 1 passed';
    return;
  }
  setStatus('verify-status', 'Verifying commitments, Merkle path, policy proof and live anchor…', '');
  verdict.className = 'verdict'; verdict.innerHTML = '<span>Verifying…</span>';
  await new Promise((r) => setTimeout(r, 20));
  const local = E.verifyReceipt(receipt);
  const checks = [{ id: 'json', label: 'Receipt is valid JSON', ok: true, detail: '' }, ...local.checks];
  if (local.checks.some((c) => c.id === 'format' && c.ok)) checks.push(...(await anchorChecks(receipt)));
  const passed = checks.filter((c) => c.ok).length;
  $('verify-checks').innerHTML = checks.map((c) => checkItem(c.ok, c.label, c.detail)).join('');
  $('check-count').textContent = `${passed} / ${checks.length} passed`;
  const ok = passed === checks.length;
  verdict.className = 'verdict ' + (ok ? 'pass' : 'fail');
  verdict.innerHTML = `<span>${ok ? 'Verified' : 'Rejected'} · ${passed}/${checks.length}</span>`;
  const d = receipt.disclosed;
  setStatus('verify-status', ok ? `Receipt accepted: position #${d.index} ${d.symbol} at ${pct(d.weightBps)} is in the anchored basket, and the basket policy holds.` : 'Receipt rejected: ' + checks.filter((c) => !c.ok).map((c) => c.label).join('; '), ok ? 'ok' : 'err');
}
$('btn-verify').addEventListener('click', runVerify);
$('btn-load-demo-receipt').addEventListener('click', async () => {
  const r = state.demo.receipts[0];
  $('verify-input').value = JSON.stringify(r, null, 2);
  state.verifyOriginal = $('verify-input').value;
  await runVerify();
});
$('btn-upload-receipt').addEventListener('click', () => $('receipt-file').click());
$('receipt-file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  $('verify-input').value = await f.text();
  state.verifyOriginal = $('verify-input').value;
  await runVerify();
  e.target.value = '';
});
$('btn-tamper').addEventListener('click', async () => {
  try {
    const r = JSON.parse($('verify-input').value);
    if (!r.disclosed) throw new Error('no disclosed position');
    if (state.verifyOriginal === null) state.verifyOriginal = $('verify-input').value;
    r.disclosed.weightBps = Number(r.disclosed.weightBps) + 100;
    $('verify-input').value = JSON.stringify(r, null, 2);
    await runVerify();
  } catch (e) { setStatus('verify-status', 'Load a receipt before tampering: ' + e.message, 'err'); }
});
$('btn-restore').addEventListener('click', async () => {
  if (state.verifyOriginal === null) { setStatus('verify-status', 'Nothing to restore yet.', ''); return; }
  $('verify-input').value = state.verifyOriginal;
  await runVerify();
});

// ------------------------------------------------------------ network
async function loadNetwork() {
  const stats = $('net-stats');
  stats.innerHTML = '<div class="stat"><span>Reading BSC…</span><strong>—</strong></div>';
  const safe = async (fn) => { try { return await fn(); } catch (e) { return { error: e.message }; } };
  const [mBlock, tBlock, tChain, mChain] = await Promise.all([
    safe(() => rpc(MAINNET, 'eth_blockNumber')),
    safe(() => rpc(TESTNET, 'eth_blockNumber')),
    safe(() => rpc(TESTNET, 'eth_chainId')),
    safe(() => rpc(MAINNET, 'eth_chainId')),
  ]);
  const n = (h) => (typeof h === 'string' ? Number(BigInt(h)).toLocaleString('en-US') : 'unavailable');
  const pill = $('netpill');
  if (typeof tChain === 'string' && typeof mChain === 'string') { pill.classList.remove('off'); $('netpill-text').textContent = `BSC mainnet ${n(mBlock)} · testnet ${n(tBlock)}`; }
  else { pill.classList.add('off'); $('netpill-text').textContent = 'BSC RPC unavailable'; }

  const rows = [];
  for (const c of CONTRACTS) {
    const url = c.net === 'main' ? MAINNET : TESTNET;
    const code = await safe(() => rpc(url, 'eth_getCode', [c.address, 'latest']));
    const bytes = typeof code === 'string' ? (code.length - 2) / 2 : 0;
    let extra = '';
    if (c.call && bytes) {
      const r = await safe(() => rpc(url, 'eth_call', [{ to: c.address, data: selector(c.call) }, 'latest']));
      if (typeof r === 'string' && r.length >= 66) extra = ' · openFourCore() = ' + short('0x' + r.slice(-40), 8, 6);
    }
    const scan = c.net === 'main' ? 'https://bscscan.com/address/' : 'https://testnet.bscscan.com/address/';
    rows.push(`<tr><td>${esc(c.name)}<br/><span class="muted small">${esc(c.doc)}</span></td><td>${c.net === 'main' ? 'BSC mainnet' : 'BSC testnet'}</td><td class="addr"><a href="${scan}${c.address}" target="_blank" rel="noopener">${esc(c.address)}</a></td><td>${bytes ? `<span class="chip ok">code ${bytes.toLocaleString('en-US')} B</span>` : '<span class="chip bad">no code</span>'}<span class="muted small">${esc(extra)}</span></td></tr>`);
  }
  $('contracts-body').innerHTML = rows.join('');
  $('contracts-updated').textContent = 'read ' + new Date().toLocaleTimeString('en-GB') + ' local time';

  const a = state.demo.demo.anchor;
  const tx = await safe(() => rpc(TESTNET, 'eth_getTransactionByHash', [a.txHash]));
  const rc = await safe(() => rpc(TESTNET, 'eth_getTransactionReceipt', [a.txHash]));
  const bal = await safe(() => rpc(TESTNET, 'eth_getBalance', [a.from, 'latest']));
  const good = tx && typeof tx === 'object' && rc && rc.status === '0x1' && tx.input.toLowerCase() === a.calldata.toLowerCase();
  $('anchor-chip').textContent = good ? 'confirmed on-chain' : 'not confirmed';
  $('anchor-chip').className = 'chip ' + (good ? 'ok' : 'bad');
  let payloadText = '';
  try { payloadText = new TextDecoder().decode(E.fromHex(tx.input)); } catch { payloadText = 'unavailable'; }
  $('anchor-kv').innerHTML = `
    <dt>Transaction</dt><dd><a href="${esc(a.explorer)}" target="_blank" rel="noopener">${esc(a.txHash)}</a></dd>
    <dt>Block</dt><dd>${tx && tx.blockNumber ? Number(BigInt(tx.blockNumber)).toLocaleString('en-US') : '—'}</dd>
    <dt>From / to</dt><dd>${esc(tx && tx.from ? tx.from : '—')} → ${esc(tx && tx.to ? tx.to : '—')}</dd>
    <dt>Calldata</dt><dd>${esc(payloadText)}</dd>
    <dt>Gas used</dt><dd>${rc && rc.gasUsed ? Number(BigInt(rc.gasUsed)).toLocaleString('en-US') : '—'}</dd>
    <dt>Issuer balance</dt><dd>${typeof bal === 'string' ? (Number(BigInt(bal)) / 1e18).toFixed(8) + ' tBNB' : '—'}</dd>`;

  stats.innerHTML = `
    <div class="stat"><span>BSC mainnet block</span><strong>${n(mBlock)}</strong><small>chain ID ${typeof mChain === 'string' ? Number(BigInt(mChain)) : '—'}</small></div>
    <div class="stat"><span>BSC testnet block</span><strong>${n(tBlock)}</strong><small>chain ID ${typeof tChain === 'string' ? Number(BigInt(tChain)) : '—'}</small></div>
    <div class="stat"><span>Anchor block</span><strong>${a.blockNumber.toLocaleString('en-US')}</strong><small>${good ? 'TRANCHE1 payload matches demo root' : 'payload mismatch'}</small></div>`;

  const sel = selector('_tokenInfos(address)');
  const trows = [];
  for (const p of state.demo.demo.positions) {
    const r = await safe(() => rpc(MAINNET, 'eth_call', [{ to: TOKEN_MANAGER_2, data: sel + p.token.slice(2).toLowerCase().padStart(64, '0') }, 'latest']));
    let managed = false; let quote = '—';
    if (typeof r === 'string' && r.length >= 2 + 128) {
      managed = ('0x' + r.slice(2 + 24, 2 + 64)) === p.token.toLowerCase();
      const q = '0x' + r.slice(2 + 64 + 24, 2 + 128);
      quote = q === '0x' + '0'.repeat(40) ? 'BNB' : short(q, 8, 6);
    }
    trows.push(`<tr><td>${esc(p.symbol)}</td><td><span class="cat ${esc(p.category)}">${p.category === 'stock-meme' ? 'Stock Meme' : 'Four.meme'}</span></td><td>${managed ? '<span class="chip ok">yes · base matches</span>' : '<span class="chip bad">no</span>'}</td><td class="mono">${esc(p.quote || quote)}</td></tr>`);
  }
  $('tokens-body').innerHTML = trows.join('');
}
$('btn-refresh-net').addEventListener('click', loadNetwork);

// ------------------------------------------------------------ boot
async function boot() {
  const res = await fetch('./demo-basket.json');
  state.demo = await res.json();
  const a = state.demo.demo.anchor;
  $('hero-root').textContent = state.demo.demo.root;
  $('hero-tx').href = a.explorer;
  loadDemo();
  await sealCurrent({ silent: true });
  setStatus('builder-status', 'Anchored demo basket loaded and sealed.', 'ok');
  const h = location.hash.slice(1);
  if (['builder', 'proofs', 'verify', 'network'].includes(h)) show(h);
  loadNetwork();
}
boot().catch((e) => setStatus('builder-status', 'Failed to load demo: ' + e.message, 'err'));

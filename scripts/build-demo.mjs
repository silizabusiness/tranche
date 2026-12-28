import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import * as E from '../src/engine.js';
const positions = [
 {symbol:'FOURCARD', token:'0x195e0552fF94087B150aA33121B0dAEb94dbfFFF', category:'four-meme', weightBps:2450, referencePrice:'0.000000005621965766', quote:'BNB'},
 {symbol:'CAPY', token:'0x902F1eBeF695C72F425Bdeef544EDAfeea05ffFF', category:'four-meme', weightBps:1800, referencePrice:'0.000000008213977741', quote:'BNB'},
 {symbol:'GOAT', token:'0x2a58890C576D7CEBE1CE5c9302A2488029FfFfFF', category:'four-meme', weightBps:1550, referencePrice:'0.000000005496012788', quote:'BNB'},
 {symbol:'PAYDEX', token:'0x4843A32b23a317d05Aa0a1aF9456BB46A30EfFff', category:'four-meme', weightBps:1200, referencePrice:'0.0000000055892887', quote:'BNB'},
 {symbol:'BUILDER', token:'0x4F432d22AB0cF919a19e0554EB20D3FC9A73fFfF', category:'stock-meme', weightBps:1600, referencePrice:'0.000001262881377552', quote:'DJTB'},
 {symbol:'四', token:'0xd7849cA313B07a8d691E1224FBcf1BFC941Bffff', category:'stock-meme', weightBps:1400, referencePrice:'0.000000017758162699', quote:'SPCXB'},
];
const policy = {maxWeightBps:3500, minStockMemeBps:2000, minFourMemeBps:5000, flaggedTokens:['0xEA1207f822e7F316a8a516740bCD06f8BD71FFfF']};
const secretsFile = 'evidence/demo-secrets.json';
let secrets;
if (existsSync(secretsFile)) secrets = JSON.parse(readFileSync(secretsFile, 'utf8'));
const basket = E.sealBasket({ basketId: 'TR-DEMO-001', name: 'Morvedre Meme & Stock Basket', positions, policy, secrets });
if (!secrets) writeFileSync(secretsFile, JSON.stringify(basket.positions.map(p => ({ salt: p.salt, rw: p.rw, rt: p.rt, rc: p.rc })), null, 2));
const pp = E.provePolicy(basket);
const out = { basketId: basket.basketId, name: basket.name, policy: basket.policy, policyHash: basket.policyHash, root: basket.root, positions: basket.positions.map((p, i) => ({ ...p, quote: positions[i].quote })), anchorPayload: E.anchorPayload(basket), anchorCalldata: E.encodeAnchorCalldata(E.anchorPayload(basket)) };
writeFileSync('evidence/demo-basket.json', JSON.stringify(out, null, 2));
writeFileSync('evidence/demo-policy-proof.json', JSON.stringify(pp));
console.log('root', basket.root, 'policyHash', basket.policyHash, 'payload', out.anchorPayload);

import { readFileSync, writeFileSync } from 'node:fs';
import { createWalletClient, createPublicClient, http, formatEther } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import * as E from '../src/engine.js';

const basket = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const payload = E.anchorPayload(basket);
const data = E.encodeAnchorCalldata(payload);
const walletFile = JSON.parse(readFileSync('/workspace/tareas-pago/.agent-wallets/agent-wallets.json', 'utf8'));
let pk = walletFile.evm.private_key; if (!pk.startsWith('0x')) pk = '0x' + pk;
const account = privateKeyToAccount(pk);
if (account.address.toLowerCase() !== '0x5b99ad394fdcfbbb69692c8743fd3f16aa46a94d') throw new Error('unexpected wallet');
const pub = createPublicClient({ chain: bscTestnet, transport: http(E.BSC_TESTNET_RPC) });
const wallet = createWalletClient({ account, chain: bscTestnet, transport: http(E.BSC_TESTNET_RPC) });
const balance = await pub.getBalance({ address: account.address });
const gasPrice = await pub.getGasPrice();
const gas = await pub.estimateGas({ account: account.address, to: account.address, data, value: 0n });
console.log('from', account.address, 'balance tBNB', formatEther(balance), 'gasPrice wei', gasPrice.toString(), 'gas', gas.toString(), 'cost tBNB', formatEther(gas * gasPrice), 'calldata bytes', (data.length - 2) / 2);
if (process.argv.includes('--dry')) process.exit(0);
if (gas * gasPrice > balance) { console.log('INSUFFICIENT'); process.exit(2); }
const hash = await wallet.sendTransaction({ to: account.address, data, value: 0n, gas, gasPrice });
console.log('tx', hash);
const receipt = await pub.waitForTransactionReceipt({ hash });
const tx = await pub.getTransaction({ hash });
const block = await pub.getBlock({ blockNumber: receipt.blockNumber });
console.log('status', receipt.status, 'block', receipt.blockNumber.toString(), 'gasUsed', receipt.gasUsed.toString());
const out = {
  network: 'BSC Testnet', chainId: 97, txHash: hash, blockNumber: Number(receipt.blockNumber),
  blockTimestamp: new Date(Number(block.timestamp) * 1000).toISOString(),
  status: receipt.status, from: tx.from, to: tx.to, gasUsed: Number(receipt.gasUsed), gasPriceWei: tx.gasPrice.toString(),
  feeWei: (receipt.gasUsed * tx.gasPrice).toString(),
  basketId: basket.basketId, merkleRoot: basket.root, policyHash: basket.policyHash, positionCount: basket.positions.length,
  payload, calldata: data,
  explorer: 'https://testnet.bscscan.com/tx/' + hash,
};
writeFileSync('evidence/anchor.json', JSON.stringify(out, null, 2));

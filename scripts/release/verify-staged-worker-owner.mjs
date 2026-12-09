import { readFile } from 'node:fs/promises';
const [receiptPath] = process.argv.slice(2);
if (!receiptPath || !/^[a-f0-9]{40}$/.test(process.env.SLOGAN_RELEASE_COMMIT ?? ''))
  throw new Error('STAGED_VERIFICATION_CONFIGURATION_REQUIRED');
const receipt = JSON.parse(await readFile(receiptPath, 'utf8'));
if (!/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(receipt.url ?? ''))
  throw new Error('STAGED_RECEIPT_INVALID');
const response = await fetch(`${receipt.url}/v1/auth/capabilities`, {
  cache: 'no-store',
  signal: AbortSignal.timeout(45_000),
});
if (
  !response.ok ||
  !response.headers.get('content-type')?.includes('application/json') ||
  response.headers.get('x-slogan-commit') !== process.env.SLOGAN_RELEASE_COMMIT
)
  throw new Error('STAGED_RUNTIME_MISMATCH');
await response.json();
console.log(JSON.stringify({ status: 'SUCCEEDED', deploymentId: receipt.deploymentId }));

import { chmod, readFile, writeFile } from 'node:fs/promises';

function envValue(source, key) {
  const line = source.split(/\r?\n/).find((entry) => entry.startsWith(`${key}=`));
  if (!line) throw new Error('ACTIVATION_SECRET_MISSING');
  const value = line.slice(key.length + 1);
  if (!value) throw new Error('ACTIVATION_SECRET_MISSING');
  return value.startsWith('"') ? JSON.parse(value) : value;
}
async function request(url, secret, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${secret}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error(`WORKER_OWNER_${response.status}`);
  return response.json();
}
const [environmentFile, receiptPath] = process.argv.slice(2);
if (!environmentFile || !receiptPath || !process.env.VERCEL_TOKEN || !process.env.VERCEL_PROJECT_ID)
  throw new Error('ACTIVATION_CONFIGURATION_REQUIRED');
const deployments = await fetch(
  `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(process.env.VERCEL_PROJECT_ID)}&target=production&limit=20`,
  {
    headers: { authorization: `Bearer ${process.env.VERCEL_TOKEN}` },
    signal: AbortSignal.timeout(45_000),
  },
).then(async (response) => {
  if (!response.ok) throw new Error('DEPLOYMENT_LOOKUP_FAILED');
  return response.json();
});
const deployment = deployments.deployments
  .filter(
    (item) =>
      item.readyState === 'READY' &&
      item.meta?.githubCommitSha === process.env.SLOGAN_RELEASE_COMMIT,
  )
  .sort((a, b) => b.createdAt - a.createdAt)[0];
if (!deployment?.url || !/^dpl_[A-Za-z0-9]+$/.test(deployment.uid ?? deployment.id ?? ''))
  throw new Error('STAGED_DEPLOYMENT_NOT_FOUND');
const url = `https://${deployment.url}`;
const secret = envValue(await readFile(environmentFile, 'utf8'), 'CRON_SECRET');
const status = await request(`${url}/api/worker-owner-activate`, secret);
const activation = await request(`${url}/api/worker-owner-activate`, secret, {
  method: 'POST',
  body: JSON.stringify({ expectedGeneration: status.generation }),
});
await writeFile(
  receiptPath,
  JSON.stringify({
    deploymentId: deployment.uid ?? deployment.id,
    url,
    generation: activation.owner.generation,
  }) + '\n',
  { mode: 0o600 },
);
await chmod(receiptPath, 0o600);
console.log(
  JSON.stringify({
    status: 'SUCCEEDED',
    deploymentId: deployment.uid ?? deployment.id,
    generation: activation.owner.generation,
  }),
);

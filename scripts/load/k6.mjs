// Prepares a running auction and runs the k6 read test against it.
//   npm run load:http -- --url http://localhost:8080 --rate 800
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { client, newUser, startAuction } from '../lib/local.mjs';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:4000' },
    rate: { type: 'string', default: '500' },
  },
});
if (spawnSync('k6', ['version']).error) {
  console.error('k6 is not installed: https://grafana.com/docs/k6/latest/set-up/install-k6/');
  process.exit(1);
}

const owner = await client(values.url, newUser('k6 reader'));
const { base } = await startAuction(owner, { name: `k6 ${Date.now()}` });
await owner.post(`${base}/live/next`);

mkdirSync('load-results', { recursive: true });
const summary = `load-results/http-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
const run = spawnSync(
  'k6',
  ['run', '--quiet', '--summary-export', summary, 'scripts/load/http-reads.k6.js'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      TARGET: values.url,
      AUCTION_PATH: base,
      TOKEN: owner.token,
      RATE: values.rate,
    },
  },
);
console.log(`Saved ${summary}`);
process.exit(run.status ?? 1);

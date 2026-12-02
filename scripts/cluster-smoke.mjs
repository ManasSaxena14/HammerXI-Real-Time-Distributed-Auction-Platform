// Checks a running cluster (npm run cluster) end to end through Nginx:
//   1. requests are spread over every node
//   2. the live channel upgrades to a WebSocket through the proxy
//   3. after one node is stopped, every request still succeeds and none reach it
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { origin, nodes } = JSON.parse(readFileSync(join(root, '.cluster/nodes.json'), 'utf8'));

function check(condition, message) {
  if (!condition) {
    console.error(`FAIL ${message}`);
    process.exit(1);
  }
  console.log(`ok   ${message}`);
}

async function spread(requests) {
  const served = new Map();
  let failed = 0;
  // In parallel, so least_conn sees concurrent work to balance
  await Promise.all(
    Array.from({ length: requests }, async () => {
      const response = await fetch(`${origin}/api/health/live`).catch(() => null);
      if (!response?.ok) return void failed++;
      const node = response.headers.get('x-served-by');
      served.set(node, (served.get(node) ?? 0) + 1);
    }),
  );
  return { served, failed };
}

const before = await spread(60);
console.log('     served by', Object.fromEntries(before.served));
check(before.failed === 0, 'every request succeeds');
check(before.served.size === nodes.length, `all ${nodes.length} nodes take traffic`);

const index = await fetch(origin);
check(index.ok && (await index.text()).includes('<div id="root">'), 'the web app is served');

const refusal = await new Promise((done) => {
  const socket = io(origin, { path: '/api/live', transports: ['websocket'], reconnection: false });
  socket.once('connect_error', (error) => {
    socket.close();
    done(error.message);
  });
  setTimeout(() => done('timeout'), 5000);
});
check(refusal === 'unauthenticated', 'the live channel reaches the API through the proxy');

if (nodes.length > 1) {
  const [victim] = nodes;
  process.kill(victim.pid, 'SIGTERM');
  // Give it time to drain and close its port
  for (let i = 0; i < 40; i++) {
    const alive = await fetch(`http://127.0.0.1:${victim.port}/api/health/live`).catch(() => null);
    if (!alive) break;
    await new Promise((done) => setTimeout(done, 250));
  }
  const after = await spread(60);
  console.log('     served by', Object.fromEntries(after.served));
  check(after.failed === 0, `no request fails after ${victim.id} stops`);
  check(!after.served.has(victim.id), `${victim.id} gets no more traffic`);
}

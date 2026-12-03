// Bid storm: many live connections competing for the same lots, as fast as the rules allow.
//
//   npm run load:bids -- --clients 100 --lots 10 --seconds 8
//   npm run load:bids -- --url http://localhost:8080        (through Nginx, several nodes)
//
// Measures how long the server takes to answer a bid and how long an accepted bid takes to reach
// every other screen, then checks the record: within each lot, accepted bids rise strictly, no
// sequence number repeats, and the sale went to the last accepted bid at its price.
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { parseArgs } from 'node:util';
import { client, connectLive, newUser, nextBid, sleep, startAuction } from '../lib/local.mjs';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:4000' },
    clients: { type: 'string', default: '50' },
    lots: { type: 'string', default: '5' },
    seconds: { type: 'string', default: '6' },
  },
});
const url = values.url;
const clients = Number(values.clients);
const lots = Number(values.lots);
const seconds = Number(values.seconds);

const percentile = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0;
const summary = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    count: sorted.length,
    p50: +percentile(sorted, 50).toFixed(2),
    p95: +percentile(sorted, 95).toFixed(2),
    p99: +percentile(sorted, 99).toFixed(2),
    max: +(sorted.at(-1) ?? 0).toFixed(2),
  };
};

const owner = await client(url, newUser('Load owner'));
// The largest purse the rules allow, so teams keep competing for the whole run
const { orgId, auction, base } = await startAuction(owner, {
  name: `Load ${Date.now()}`,
  purse: 1000 * 10_000_000,
});
const teams = auction.franchises.map((team) => team.id);
const increments = auction.rules.increments;
console.log(`Auction ${auction.id}: ${teams.length} teams, ${clients} connections, ${lots} lots`);

// The organiser can bid for any team, so every connection signs in as the organiser and plays
// one team; the per-connection rate limit still applies to each
const ackMs = [];
const fanoutMs = [];
const outcomes = {};
const sockets = [];
const state = { lot: null, price: 0, leader: null, seq: 0 };

await Promise.all(
  Array.from({ length: clients }, async (_, index) => {
    const socket = connectLive(url, owner.token);
    await new Promise((done, fail) => {
      socket.once('connect', done);
      socket.once('connect_error', fail);
    });
    const joined = await socket.timeout(5000).emitWithAck('join', { orgId, auctionId: auction.id });
    if (!joined.ok) throw new Error(`join failed: ${joined.message}`);
    // Clock offset, from the fastest of a few round trips
    let offset = 0;
    let best = Infinity;
    for (let i = 0; i < 3; i++) {
      const sent = performance.timeOrigin + performance.now();
      const server = await socket.timeout(2000).emitWithAck('time');
      const received = performance.timeOrigin + performance.now();
      if (received - sent < best) {
        best = received - sent;
        offset = server + best / 2 - received;
      }
    }
    socket.on('live:bid', (event) => {
      fanoutMs.push(performance.timeOrigin + performance.now() + offset - event.now);
      if (event.seq > state.seq)
        Object.assign(state, { price: event.price, leader: event.leaderId, seq: event.seq });
    });
    sockets.push({ socket, team: teams[index % teams.length] });
  }),
);

async function storm(until) {
  await Promise.all(
    sockets.map(async ({ socket, team }) => {
      while (Date.now() < until) {
        // Jitter keeps connections from moving in lockstep; the rate limit allows 8 a second
        await sleep(130 + Math.random() * 120);
        if (state.leader === team) continue;
        const amount = state.leader ? nextBid(state.price, increments) : state.price;
        const started = performance.now();
        try {
          const ack = await socket.timeout(3000).emitWithAck('bid', {
            auctionId: auction.id,
            franchiseId: team,
            amount,
            requestId: crypto.randomUUID().replaceAll('-', ''),
          });
          ackMs.push(performance.now() - started);
          const key = ack.ok ? 'accepted' : ack.code;
          outcomes[key] = (outcomes[key] ?? 0) + 1;
        } catch {
          outcomes.timeout = (outcomes.timeout ?? 0) + 1;
        }
      }
    }),
  );
}

const started = Date.now();
const lotResults = [];
for (let n = 0; n < lots; n++) {
  const { snapshot } = await owner.post(`${base}/live/next`);
  Object.assign(state, {
    lot: snapshot.lot.playerId,
    price: snapshot.lot.price,
    leader: null,
    seq: snapshot.seq,
  });
  await storm(Date.now() + seconds * 1000);
  const closed = await owner.post(`${base}/live/sold`);
  lotResults.push(closed.snapshot.lastResult);
  process.stdout.write(`lot ${n + 1}/${lots} sold for ${closed.snapshot.lastResult.price}\n`);
}
const elapsed = (Date.now() - started) / 1000;
for (const { socket } of sockets) socket.disconnect();

// Correctness, from the permanent record once the event writer has caught up
await sleep(1500);
const events = [];
for (let after = 0; ;) {
  const page = (await owner.get(`${base}/live/events?after=${after}&limit=500`)).events;
  events.push(...page);
  if (page.length < 500) break;
  after = page.at(-1).seq;
}
const problems = [];
const seqs = events.map((event) => event.seq);
if (new Set(seqs).size !== seqs.length) problems.push('a sequence number repeats');
if (seqs.some((seq, i) => i > 0 && seq !== seqs[i - 1] + 1)) problems.push('the sequence has gaps');
let lastBid = null;
for (const event of events) {
  if (event.type === 'open') lastBid = null;
  if (event.type === 'bid') {
    const amount = Number(event.payload.amount);
    if (lastBid && amount <= lastBid.amount) problems.push(`bid ${event.seq} did not rise`);
    lastBid = { amount, team: event.payload.team };
  }
  if (event.type === 'sold' && lastBid) {
    if (event.payload.team !== lastBid.team || Number(event.payload.amount) !== lastBid.amount) {
      problems.push(`sale ${event.seq} did not go to the last bid`);
    }
  }
}
const accepted = events.filter((event) => event.type === 'bid').length;

const report = {
  when: new Date().toISOString(),
  target: url,
  machine: `${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, Node ${process.versions.node}`,
  connections: clients,
  lots,
  secondsPerLot: seconds,
  attempts: ackMs.length,
  outcomes,
  acceptedPerSecond: +(accepted / elapsed).toFixed(1),
  attemptsPerSecond: +(ackMs.length / elapsed).toFixed(1),
  bidAckMs: summary(ackMs),
  fanoutMs: summary(fanoutMs.filter((ms) => ms >= 0)),
  eventsChecked: events.length,
  correct: problems.length === 0,
  problems: problems.slice(0, 10),
};
mkdirSync('load-results', { recursive: true });
const file = `load-results/bids-${report.when.replace(/[:.]/g, '-')}.json`;
writeFileSync(file, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`Saved ${file}`);
process.exit(report.correct ? 0 : 1);

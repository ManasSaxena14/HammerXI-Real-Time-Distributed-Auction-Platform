// Runs a live auction by itself so the room and the projector can be watched or recorded:
// an auctioneer opens each lot and one bidder per team bids with its own budget and temper.
//
//   npm run demo                         as the first account in the local sign-in stand-in
//   npm run demo -- --email you@x.test --lots 20 --format sealed
//
// Local stack only (see scripts/lib/local.mjs). The bots bid through the same live channel as a
// browser, so every rule applies to them.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { client, connectLive, nextBid, sleep, startAuction } from './lib/local.mjs';

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:4000' },
    web: { type: 'string', default: 'http://localhost:5173' },
    email: { type: 'string' },
    lots: { type: 'string', default: '12' },
    format: { type: 'string', default: 'open' },
  },
});

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const accounts = Object.values(
  JSON.parse(readFileSync(join(root, 'apps/api/.dev-auth.json'), 'utf8')).users,
);
const account = values.email
  ? accounts.find((user) => user.email === values.email.toLowerCase())
  : accounts[0];
if (!account) {
  console.error('No local account found. Sign up once in the web app, then run the demo.');
  process.exit(1);
}

const api = await client(values.url, { id: account.id, email: account.email, name: account.name });
const { presets } = await api.get('/api/auction-presets');
const preset = presets[0];
// The first league this account runs, so demos land beside its other auctions
const { organizations } = await api.get('/api/orgs');
const league = organizations.find((org) => ['owner', 'organiser'].includes(org.role));
const { orgId, auction, base } = await startAuction(api, {
  orgId: league?.id,
  presetId: preset.id,
  name: `${preset.name} demo ${new Date().toTimeString().slice(0, 5)}`,
  format: values.format,
});
const room = `${values.web}/orgs/${orgId}/auctions/${auction.id}`;
console.log(`\n${auction.name} is live with ${auction.franchises.length} teams`);
console.log(`  Room       ${room}/room`);
console.log(`  Projector  ${room}/projector`);
console.log(`  Results    ${room}/results\n`);

const socket = connectLive(values.url, api.token);
await new Promise((done, fail) => {
  socket.once('connect', done);
  socket.once('connect_error', fail);
});
const joined = await socket.emitWithAck('join', { orgId, auctionId: auction.id });
if (!joined.ok) throw new Error(joined.message);

let snapshot = joined.snapshot;
socket.on('live:state', (next) => (snapshot = next));
socket.on('live:result', ({ snapshot: next }) => (snapshot = next));
socket.on('live:bid', (event) => {
  if (snapshot?.lot?.playerId === event.playerId) {
    snapshot.lot = { ...snapshot.lot, price: event.price, leaderId: event.leaderId };
  }
});

// Each team values a player at its base price times a multiplier that grows with the rating,
// plus a temper of its own, and stops there or when its purse runs low
const bidders = auction.franchises.map((team) => ({
  team,
  temper: 0.6 + Math.random() * 1.2,
  patience: 250 + Math.random() * 700,
}));
const worth = (bidder, lot) =>
  lot.basePrice * (1 + ((lot.rating ?? 60) / 100) ** 3 * 2.5 * bidder.temper);

async function playLot() {
  // In a sealed lot each team bids once
  const sealedBy = new Set();
  while (snapshot?.lot && snapshot.phase === 'bidding') {
    const lot = snapshot.lot;
    const amount = lot.leaderId ? nextBid(lot.price, auction.rules.increments) : lot.price;
    const keen = bidders.filter(
      (bidder) =>
        bidder.team.id !== lot.leaderId &&
        !sealedBy.has(bidder.team.id) &&
        amount <= worth(bidder, lot) &&
        amount <= (snapshot.teams[bidder.team.id]?.purse ?? 0) * 0.35,
    );
    if (keen.length === 0) {
      await sleep(400);
      continue;
    }
    const bidder = keen[Math.floor(Math.random() * keen.length)];
    await sleep(bidder.patience * (0.4 + Math.random()));
    if (snapshot.phase !== 'bidding' || snapshot.lot?.playerId !== lot.playerId) return;
    const sealedAmount = Math.round(worth(bidder, lot) / 500_000) * 500_000;
    await socket.emitWithAck('bid', {
      auctionId: auction.id,
      franchiseId: bidder.team.id,
      amount: snapshot.format === 'sealed' ? Math.max(lot.basePrice, sealedAmount) : amount,
      requestId: crypto.randomUUID().replaceAll('-', ''),
    });
    if (snapshot.format === 'sealed') sealedBy.add(bidder.team.id);
  }
}

for (let n = 0; n < Number(values.lots); n++) {
  ({ snapshot } = await api.post(`${base}/live/next`));
  console.log(`Lot ${snapshot.lot.lot}: ${snapshot.lot.name}`);
  await playLot();
  // The server's hammer closes the lot when the clock runs out
  while (snapshot?.lot) await sleep(250);
  const result = snapshot.lastResult;
  const team = auction.franchises.find((item) => item.id === result?.franchiseId);
  console.log(
    result?.type === 'sold'
      ? `  sold to ${team?.code} for ₹${(result.price / 1e7).toFixed(2)} Cr`
      : '  unsold',
  );
  await sleep(3500);
}
await api.post(`${base}/live/end`);
console.log(`\nDone. Results: ${room}/results`);
socket.disconnect();
